const Session = require('../models/Session');
const Message = require('../models/Message');
const User = require('../models/User');
const multer = require('multer');
const path = require('path');

// ================== MULTER ==================
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, './uploads/message-uploads'),
  filename: (req, file, cb) => cb(null, `${Date.now()}${path.extname(file.originalname)}`)
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }
}).single('file');

// ================== SOCKET ==================
let sessionSocket;

const setSocketIO = (io) => {
  sessionSocket = io;

  io.on("connection", (socket) => {
    const sessionId = socket.handshake.query.sessionId;

    if (sessionId) {
      socket.join(sessionId);
      console.log("User joined session:", sessionId);
    }

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });
};

// ================== SEND SESSION REQUEST ==================
const sendSessionRequest = async (req, res) => {
  try {

    const { receiverId, skill } = req.body;

    const newSession = new Session({
      userId1: req.user.id,
      userId2: receiverId,
      skill,
      status: "pending"
    });

    await newSession.save();

    res.json({ message: "Session request sent", session: newSession });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== ACCEPT SESSION ==================
const acceptSessionRequest = async (req, res) => {
  try {

    const { sessionId } = req.body;

    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    session.status = "accepted";
    await session.save();

    res.json({ message: "Session accepted", session });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== GET PENDING ==================
const getPendingSessions = async (req, res) => {
  try {

    const sessions = await Session.find({
      userId2: req.user.id,
      status: "pending"
    });

    res.json(sessions);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== GET ACCEPTED ==================
const getAcceptedSessions = async (req, res) => {
  try {

    const sessions = await Session.find({
      $or: [
        { userId1: req.user.id },
        { userId2: req.user.id }
      ],
      status: "accepted"
    });

    res.json(sessions);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== ACCEPTED ONLY ==================
const getOnlyAcceptedSessions = async (req, res) => {
  try {

    const sessions = await Session.find({
      status: "accepted"
    });

    res.json(sessions);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== COMPLETED ==================
const getCompletedSessions = async (req, res) => {
  try {

    const sessions = await Session.find({
      status: "completed"
    });

    res.json(sessions);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== CANCELED ==================
const getCanceledSessions = async (req, res) => {
  try {

    const sessions = await Session.find({
      status: "canceled"
    });

    res.json(sessions);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== SEND MESSAGE ==================
const sendMessage = async (req, res) => {
  try {

    const { sessionId, content } = req.body;

    const senderId = req.user.id;

    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    const receiverId =
      session.userId1.toString() === senderId
        ? session.userId2
        : session.userId1;

    let mediaUrl = null;
    let mediaType = null;

    if (req.file) {
      mediaUrl = `http://localhost:5000/uploads/message-uploads/${req.file.filename}`;

      if (req.file.mimetype.startsWith("image")) mediaType = "image";
      else if (req.file.mimetype.startsWith("video")) mediaType = "video";
      else if (req.file.mimetype.startsWith("audio")) mediaType = "audio";
    }

    const newMessage = await Message.create({
      sessionId,
      senderId,
      receiverId,
      content,
      mediaUrl,
      mediaType
    });

    if (sessionSocket) {
      sessionSocket.to(sessionId).emit("receive_message", newMessage);
    }

    res.json({ message: "Message sent", data: newMessage });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== GET MESSAGES ==================
const getMessages = async (req, res) => {
  try {

    const { sessionId } = req.params;

    const messages = await Message.find({ sessionId });

    res.json(messages);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== SCHEDULE SESSION ==================
const scheduleSession = async (req, res) => {
  try {

    const { sessionId, date } = req.body;

    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    session.scheduledTime = date;

    await session.save();

    res.json({ message: "Session scheduled", session });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== MARK SESSION ==================
const markSessionAsCompletedOrCanceled = async (req, res) => {
  try {

    const { sessionId, status } = req.body;

    const session = await Session.findById(sessionId);

    session.status = status;

    await session.save();

    res.json({ message: "Session updated", session });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== USER RATING ==================
const getUserAverageRating = async (req, res) => {
  try {

    const { userId } = req.params;

    const sessions = await Session.find({
      userId2: userId,
      rating: { $exists: true }
    });

    const avg =
      sessions.reduce((sum, s) => sum + s.rating, 0) /
      (sessions.length || 1);

    res.json({ averageRating: avg });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ================== EXPORT ==================
module.exports = {
  upload,
  setSocketIO,
  sendSessionRequest,
  acceptSessionRequest,
  getPendingSessions,
  getAcceptedSessions,
  getOnlyAcceptedSessions,
  getCompletedSessions,
  getCanceledSessions,
  sendMessage,
  getMessages,
  scheduleSession,
  markSessionAsCompletedOrCanceled,
  getUserAverageRating
};