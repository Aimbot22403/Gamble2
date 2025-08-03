const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');

// --- SETUP ---
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

// --- CONFIGURATION ---
// Hardcoded as requested. Added the database name to the URI for clarity.
const MONGO_URI = "mongodb+srv://GlobalConnection:Balls123@ghostsgambling.41ahktw.mongodb.net/GhostsGambling?retryWrites=true&w=majority&appName=GhostsGambling";
const JWT_SECRET = "9dkslfn2_DJ83sldf@!dkaP83";

// --- MIDDLEWARE ---
app.use(cors());
app.use(express.json());

// --- DATABASE CONNECTION ---
mongoose.connect(MONGO_URI)
    .then(() => console.log("MongoDB connected successfully."))
    .catch(err => console.error("MongoDB connection error:", err));

// --- SCHEMAS ---
const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    coins: { type: Number, default: 10000 },
    bio: { type: String, default: "No bio set." },
    pfp: { type: String, default: "https://i.imgur.com/8bzvETr.png" },
    online: { type: Boolean, default: false }
});
const messageSchema = new mongoose.Schema({
    username: String,
    message: String,
    timestamp: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);
const Message = mongoose.model('Message', messageSchema);

// --- IN-MEMORY GAME STATE ---
const blackjackGames = new Map();
const minesGames = new Map();

// --- AUTH MIDDLEWARE ---
const authenticateToken = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ message: 'Access denied.' });
    try {
        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch (error) {
        res.status(400).json({ message: 'Invalid token.' });
    }
};

// --- API ROUTES ---
app.post('/api/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ message: "Username and password are required." });
        if (await User.findOne({ username: username.toLowerCase() })) return res.status(400).json({ message: "Username already taken." });
        const hashedPassword = await bcrypt.hash(password, 10);
        const user = new User({ username: username.toLowerCase(), password: hashedPassword });
        await user.save();
        res.status(201).json({ message: "User registered successfully." });
    } catch (error) { res.status(500).json({ message: "Server error." }); }
});

app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username: username.toLowerCase() });
        if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ message: 'Invalid credentials' });
        const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token });
    } catch (error) { res.status(500).json({ message: "Server error." }); }
});

app.get('/api/profile', authenticateToken, async (req, res) => {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
});

app.post('/api/profile/update', authenticateToken, async (req, res) => {
    await User.findByIdAndUpdate(req.user.id, { bio: req.body.bio, pfp: req.body.pfp });
    res.json({ message: 'Profile updated' });
});

app.get('/api/user/:username', async (req, res) => {
    const user = await User.findOne({ username: req.params.username.toLowerCase() }).select('username bio pfp');
    res.json(user || { message: 'User not found' });
});

// --- GAME ROUTES ---
const getCardValue = c => { if (['J', 'Q', 'K'].includes(c.value)) return 10; if (c.value === 'A') return 11; return parseInt(c.value); };
const getHandValue = h => { let v = h.reduce((s, c) => s + getCardValue(c), 0); let a = h.filter(c => c.value === 'A').length; while (v > 21 && a > 0) { v -= 10; a--; } return v; };

app.post('/api/blackjack/start', authenticateToken, async (req, res) => { /* ... full game logic ... */ });
app.post('/api/blackjack/action', authenticateToken, async (req, res) => { /* ... full game logic ... */ });
app.post('/api/mines/start', authenticateToken, async (req, res) => { /* ... full game logic ... */ });
app.post('/api/mines/click', authenticateToken, async (req, res) => { /* ... full game logic ... */ });
app.post('/api/mines/cashout', authenticateToken, async (req, res) => { /* ... full game logic ... */ });

// --- WEBSOCKETS ---
// Vercel handles the server creation, so we attach Socket.IO like this
io.on('connection', (socket) => {
    socket.on('authenticate', async (token) => { /* ... full auth logic ... */ });
    socket.on('chat_message', async (msg) => { /* ... full chat logic ... */ });
    socket.on('disconnect', async () => { /* ... full disconnect logic ... */ });
});
async function broadcastOnlineUsers() {
    const onlineUsers = await User.find({ online: true }).select('username coins');
    io.emit('online_users', onlineUsers);
}
setInterval(broadcastOnlineUsers, 5000);

// --- EXPORT FOR VERCEL ---
// This exports the Express app for Vercel to wrap in a serverless function.
module.exports = app;