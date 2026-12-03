// Simple backend for handling OTP emails
// This file should be run separately from the React app
// You can use: node backend/server.js

import express from 'express';
import nodemailer from 'nodemailer';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dns from 'dns';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // photos are sent as text, default 100kb limit is too small

// Database file path
const DB_PATH = path.join(__dirname, 'database.json');

// Database operations
const readDatabase = () => {
  try {
    const data = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading database:', error);
    return {
      users: [],
      sellers: [],
      products: [],
      orders: [],
      coupons: [],
      supportTickets: [],
      otpStore: {}
    };
  }
};

const writeDatabase = (data) => {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error writing database:', error);
  }
};

const emailService = process.env.EMAIL_SERVICE || 'gmail';
const emailUser = process.env.EMAIL_USER;
const emailPass = process.env.EMAIL_PASS;

if (!emailUser || !emailPass) {
  console.warn('Warning: EMAIL_USER or EMAIL_PASS is not set. OTP emails will fail until these values are configured.');
}

// Find Gmail's address using Windows' own DNS lookup (works on networks
// where Node's direct DNS queries are blocked -> "queryA ETIMEOUT smtp.gmail.com")
let realTransporter = null;
const getTransporter = async () => {
  if (realTransporter) return realTransporter;
  const { address } = await dns.promises.lookup('smtp.gmail.com', { family: 4 });
  realTransporter = nodemailer.createTransport({
    host: address,
    port: 465,
    secure: true,
    auth: { user: emailUser, pass: emailPass },
    tls: { servername: 'smtp.gmail.com' }
  });
  return realTransporter;
};
const transporter = {
  sendMail: async (options) => (await getTransporter()).sendMail(options),
  verify: async () => (await getTransporter()).verify()
};

transporter.verify().then(() => {
  console.log('✅ Email transporter verified successfully');
}).catch((error) => {
  console.warn('⚠️ Email transporter verification failed. OTP emails may not send.', error.message);
});

// Utility functions
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const generateTempPassword = () => {
  return crypto.randomBytes(8).toString('hex');
};

const hashPassword = async (password) => {
  return await bcrypt.hash(password, 10);
};

const verifyPassword = async (password, hash) => {
  return await bcrypt.compare(password, hash);
};

const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const verifyToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
};

// Middleware to verify JWT
const authenticateToken = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ success: false, message: 'Access token required' });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(403).json({ success: false, message: 'Invalid token' });
  }

  req.user = decoded;
  next();
};

// Send OTP Email
app.post('/api/send-otp', async (req, res) => {
  try {
    const { email, userType } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      });
    }

    const otp = generateOTP();

    // Prepare email content
    const subject = userType === 'seller'
      ? 'Your Seller Registration OTP - IIMSTC'
      : 'Your Account Verification OTP - IIMSTC';

    const htmlContent = getEmailTemplate(otp, userType);

    // Send email
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject,
      html: htmlContent
    });

    // Store OTP in database (5 minutes)
    const db = readDatabase();
    db.otpStore[email] = {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000,
      userType
    };
    writeDatabase(db);

    res.status(200).json({
      success: true,
      message: 'OTP sent successfully',
      email: email
    });
  } catch (error) {
    console.error('Error sending OTP:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send OTP: ' + error.message
    });
  }
});

// Verify OTP
app.post('/api/verify-otp', (req, res) => {
  try {
    const { email, otp, userType } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Email and OTP are required'
      });
    }

    const db = readDatabase();
    const storedOTP = db.otpStore[email];

    if (!storedOTP) {
      return res.status(400).json({
        success: false,
        message: 'OTP not found. Please request a new one.'
      });
    }

    if (Date.now() > storedOTP.expiresAt) {
      delete db.otpStore[email];
      writeDatabase(db);
      return res.status(400).json({
        success: false,
        message: 'OTP has expired. Please request a new one.'
      });
    }

    if (storedOTP.otp !== otp) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP'
      });
    }

    // OTP verified, remove it
    delete db.otpStore[email];
    writeDatabase(db);

    res.status(200).json({
      success: true,
      message: 'OTP verified successfully',
      email: email
    });
  } catch (error) {
    console.error('Error verifying OTP:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify OTP: ' + error.message
    });
  }
});

// Complete Signup
app.post('/api/complete-signup', async (req, res) => {
  try {
    const { email, name, password, phone } = req.body;

    // Check if user already exists
    const db = readDatabase();
    const existingUser = db.users.find(u => u.email === email);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists'
      });
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create user
    const user = {
      id: Date.now().toString(),
      name,
      email,
      password: hashedPassword,
      phone,
      role: 'user',
      accountStatus: 'active',
      createdAt: new Date().toISOString()
    };

    db.users.push(user);
    writeDatabase(db);

    // Send confirmation email
    const confirmationEmail = getSignupConfirmationTemplate(name);
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'Welcome to IIMSTC - Account Created Successfully',
      html: confirmationEmail
    });

    const token = generateToken(user);

    res.status(200).json({
      success: true,
      message: 'Account created successfully',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      token
    });
  } catch (error) {
    console.error('Error completing signup:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to complete signup: ' + error.message
    });
  }
});

// Complete Seller Registration
app.post('/api/complete-seller-registration', async (req, res) => {
  try {
    const { email, businessName, businessType, password, phone, address } = req.body;

    // Check if seller already exists
    const db = readDatabase();
    const existingSeller = db.sellers.find(s => s.email === email);
    if (existingSeller) {
      return res.status(400).json({
        success: false,
        message: 'Seller already exists'
      });
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create seller
    const seller = {
      id: Date.now().toString(),
      businessName,
      businessType,
      email,
      password: hashedPassword,
      phone,
      address,
      role: 'seller',
      status: 'approved',
      products: [],
      createdAt: new Date().toISOString()
    };

    db.sellers.push(seller);
    writeDatabase(db);

    // Send confirmation email
    const confirmationEmail = getSellerConfirmationTemplate(businessName);
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'Welcome to IIMSTC Seller Portal - Account Created Successfully',
      html: confirmationEmail
    });

    const token = generateToken(seller);

    res.status(200).json({
      success: true,
      message: 'Seller account created successfully. Please wait for admin approval.',
      seller: {
        id: seller.id,
        businessName: seller.businessName,
        email: seller.email,
        status: seller.status
      },
      token
    });
  } catch (error) {
    console.error('Error completing seller registration:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to complete seller registration: ' + error.message
    });
  }
});

// Email Templates
function getEmailTemplate(otp, userType) {
  const title = userType === 'seller' ? 'Seller Registration' : 'Account Verification';
  const message = userType === 'seller'
    ? 'Complete your seller registration on IIMSTC'
    : 'Verify your email to create your IIMSTC account';

  return `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f5f5f5; }
            .container { max-width: 500px; margin: 20px auto; background: white; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; }
            .content { padding: 30px; }
            .otp-box { background: #f0f4ff; border: 2px solid #667eea; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0; }
            .otp-code { font-size: 36px; font-weight: bold; color: #667eea; letter-spacing: 5px; }
            .footer { background: #f9f9f9; padding: 20px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #eee; }
            .warning { font-size: 12px; color: #999; margin-top: 10px; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>IIMSTC - ${title}</h2>
            </div>
            <div class="content">
                <p>Hello,</p>
                <p>${message}. Use the OTP below:</p>
                <div class="otp-box">
                    <div class="otp-code">${otp}</div>
                </div>
                <p style="color: #666; margin-top: 20px;">This OTP will expire in 5 minutes.</p>
                <p class="warning">⚠️ Never share this OTP with anyone. IIMSTC staff will never ask for it.</p>
            </div>
            <div class="footer">
                <p>If you didn't request this, please ignore this email.</p>
                <p>&copy; 2024 IIMSTC. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
  `;
}

function getSignupConfirmationTemplate(name) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f5f5f5; }
            .container { max-width: 500px; margin: 20px auto; background: white; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; }
            .content { padding: 30px; }
            .success-badge { background: #10b981; color: white; padding: 10px 20px; border-radius: 5px; display: inline-block; margin: 15px 0; }
            .footer { background: #f9f9f9; padding: 20px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #eee; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>✓ Account Created Successfully</h2>
            </div>
            <div class="content">
                <p>Hello ${name},</p>
                <p>Welcome to IIMSTC! Your account has been created successfully.</p>
                <div class="success-badge">Account Verified</div>
                <p>You can now:</p>
                <ul>
                    <li>Browse and purchase authentic crafts</li>
                    <li>Support rural artisans directly</li>
                    <li>Track your orders</li>
                </ul>
                <p>Thank you for being part of our community!</p>
            </div>
            <div class="footer">
                <p>&copy; 2024 IIMSTC. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
  `;
}

function getSellerConfirmationTemplate(businessName) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f5f5f5; }
            .container { max-width: 500px; margin: 20px auto; background: white; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; }
            .content { padding: 30px; }
            .success-badge { background: #10b981; color: white; padding: 10px 20px; border-radius: 5px; display: inline-block; margin: 15px 0; }
            .footer { background: #f9f9f9; padding: 20px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #eee; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>✓ Seller Account Created Successfully</h2>
            </div>
            <div class="content">
                <p>Hello ${businessName},</p>
                <p>Your seller account on IIMSTC has been created successfully!</p>
                <div class="success-badge">Account Verified</div>
                <p>You can now:</p>
                <ul>
                    <li>Add and manage your products</li>
                    <li>Track sales and orders</li>
                    <li>Reach customers across India</li>
                    <li>Grow your business with IIMSTC</li>
                </ul>
                <p>Welcome to the IIMSTC Seller Community!</p>
            </div>
            <div class="footer">
                <p>&copy; 2024 IIMSTC. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
  `;
}

// ============= ADMIN PANEL APIS =============

// Helper: "5 min ago", "2 hours ago", ...
const timeAgo = (date) => {
  const sec = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} hours ago`;
  return `${Math.floor(sec / 86400)} days ago`;
};

// Get Admin Dashboard Stats (REAL numbers from database.json)
app.get('/api/admin/dashboard-stats', (req, res) => {
  const db = readDatabase();
  const users = db.users || [], sellers = db.sellers || [], products = db.products || [], orders = db.orders || [];

  const stats = {
    totalUsers: users.length,
    totalSellers: sellers.length,
    pendingSellers: sellers.filter(s => s.status === 'pending').length,
    totalProducts: products.length,
    pendingProducts: products.filter(p => p.status === 'pending').length,
    approvedProducts: products.filter(p => p.status === 'approved').length,
    totalOrders: orders.length,
    totalRevenue: orders.reduce((sum, o) => sum + (Number(String(o.total).replace(/,/g, '')) || 0), 0),
    activeChats: Object.keys(supportChats).length
  };

  // Recent activity: newest events across users, sellers, products and orders
  const sellerName = (id) => (sellers.find(s => s.id === id) || {}).businessName || 'A seller';
  const events = [
    ...users.map(u => ({ type: 'user', date: u.createdAt, message: `New customer registered: ${u.name}` })),
    ...sellers.map(s => ({ type: 'seller', date: s.createdAt, message: `New seller registered: ${s.businessName}` })),
    ...products.map(p => ({ type: 'product', date: p.createdAt, message: `${sellerName(p.sellerId)} added "${p.name}" (${p.status})` })),
    ...orders.map(o => ({ type: 'order', date: o.date, message: `Order ${o.id} placed - ₹${Number(String(o.total).replace(/,/g, '')).toLocaleString('en-IN')}` }))
  ]
    .filter(e => e.date)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 8)
    .map((e, i) => ({ id: i + 1, type: e.type, message: e.message, time: timeAgo(e.date) }));

  res.json({ success: true, stats, recentActivity: events });
});

// Get All Sellers (real, without password hashes)
app.get('/api/admin/sellers', (req, res) => {
  const db = readDatabase();
  const sellers = (db.sellers || []).map(s => ({
    id: s.id,
    name: s.businessName,
    email: s.email,
    phone: s.phone || '',
    products: (db.products || []).filter(p => p.sellerId === s.id).length,
    status: s.status || 'approved',
    date: s.createdAt ? new Date(s.createdAt).toLocaleDateString() : ''
  }));
  res.json({ success: true, sellers });
});

// Approve / Reject Seller (really saves now)
app.post('/api/admin/seller-action', (req, res) => {
  const { sellerId, action } = req.body;
  if (!sellerId || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({ success: false, message: 'sellerId and action (approve | reject) are required' });
  }
  const db = readDatabase();
  const seller = db.sellers.find(s => s.id === String(sellerId));
  if (!seller) return res.status(404).json({ success: false, message: 'Seller not found' });

  seller.status = action === 'approve' ? 'approved' : 'rejected';
  writeDatabase(db);
  res.json({ success: true, message: `Seller ${seller.status}` });
});

// Analytics (REAL): revenue per day for last 7 days, new users per week for last 4 weeks
app.get('/api/admin/analytics', (req, res) => {
  const db = readDatabase();
  const orders = db.orders || [];
  const people = [...(db.users || []), ...(db.sellers || [])];
  const dayMs = 24 * 60 * 60 * 1000;
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);

  const salesByDay = [];
  for (let i = 6; i >= 0; i--) {
    const from = startOfToday.getTime() - i * dayMs, to = from + dayMs;
    const dayOrders = orders.filter(o => { const t = new Date(o.date).getTime(); return t >= from && t < to; });
    salesByDay.push({
      label: new Date(from).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      value: dayOrders.reduce((sum, o) => sum + (Number(String(o.total).replace(/,/g, '')) || 0), 0),
      orders: dayOrders.length
    });
  }

  const usersByWeek = [];
  for (let i = 3; i >= 0; i--) {
    const to = startOfToday.getTime() + dayMs - i * 7 * dayMs, from = to - 7 * dayMs;
    usersByWeek.push({
      label: i === 0 ? 'This week' : `${i} week${i > 1 ? 's' : ''} ago`,
      value: people.filter(p => { const t = new Date(p.createdAt).getTime(); return t >= from && t < to; }).length
    });
  }

  const products = db.products || [];
  const productsByStatus = ['pending', 'approved', 'rejected'].map(st => ({
    label: st, value: products.filter(p => p.status === st).length
  }));

  res.json({ success: true, salesByDay, usersByWeek, productsByStatus });
});

// Get All Users
app.get('/api/admin/users', (req, res) => {
  const db = readDatabase();
  const allUsers = (db.users || []).map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    joined: u.createdAt ? new Date(u.createdAt).toLocaleDateString() : new Date().toLocaleDateString(),
    status: u.accountStatus || 'active'
  }));

  res.json({
    success: true,
    users: allUsers
  });
});

// Get All Orders
app.get('/api/admin/orders', (req, res) => {
  const db = readDatabase();
  const adminOrders = (db.orders || []).map(order => {
    let customerName = 'Unknown User';
    const user = db.users.find(u => u.id === order.userId) || db.sellers.find(s => s.id === order.userId);
    if (user) {
      customerName = user.name || user.businessName;
    }

    return {
      id: order.id,
      customer: customerName,
      amount: order.total,
      items: (order.items || []).reduce((n, i) => n + (Number(i.quantity) || 1), 0),
      paymentMethod: order.paymentMethod || '',
      seller: order.seller || '-',
      adminCanProcess: !order.sellerId,
      status: order.status,
      date: new Date(order.date).toLocaleDateString(),
      sortDate: order.date
    };
  });

  adminOrders.sort((a, b) => new Date(b.sortDate) - new Date(a.sortDate));

  res.json({
    success: true,
    orders: adminOrders
  });
});

// Admin: one order (for the invoice)
app.get('/api/admin/orders/:orderId', (req, res) => {
  const db = readDatabase();
  const order = (db.orders || []).find(o => o.id === req.params.orderId);
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  const customer = (db.users || []).find(u => u.id === order.userId);
  res.json({ success: true, order, customer: customer ? { name: customer.name, email: customer.email, phone: customer.phone } : null });
});

// Admin: change order status - ONLY for orders of sample products (no seller account).
// Orders of seller products are processed by the seller.
app.post('/api/admin/order-status', (req, res) => {
  const { orderId, status } = req.body;
  const db = readDatabase();
  const order = (db.orders || []).find(o => o.id === orderId);
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  if (order.sellerId) {
    return res.status(403).json({ success: false, message: 'This order is processed by the seller.' });
  }
  const error = applyOrderStatus(db, order, status);
  if (error) return res.status(400).json({ success: false, message: error });
  writeDatabase(db);
  res.json({ success: true, message: `Order marked as ${order.status}`, order });
});

// Get Support Tickets (REAL): customer support chats + saved tickets
app.get('/api/admin/support-tickets', (req, res) => {
  const db = readDatabase();
  const nameOf = (id) => {
    const u = (db.users || []).find(x => x.id === id) || (db.sellers || []).find(x => x.id === id);
    return u ? (u.name || u.businessName) : `User ${id}`;
  };

  const fromChats = Object.values(supportChats).map(chat => {
    const userMsgs = chat.messages.filter(m => m.sender === 'user');
    const last = chat.messages[chat.messages.length - 1];
    return {
      id: 'CHAT-' + chat.userId,
      customer: nameOf(chat.userId),
      subject: userMsgs.length ? userMsgs[userMsgs.length - 1].text.slice(0, 60) : '(no message yet)',
      messages: chat.messages.length,
      status: last && last.sender === 'user' ? 'open' : 'answered',
      date: new Date(chat.createdAt).toLocaleDateString()
    };
  }).filter(t => t.subject !== '(no message yet)');

  const fromTickets = (db.supportTickets || []).map(t => ({
    id: t.id,
    customer: nameOf(t.userId),
    subject: t.subject,
    messages: Array.isArray(t.messages) ? t.messages.length : 0,
    status: t.status || 'open',
    date: t.createdAt ? new Date(t.createdAt).toLocaleDateString() : ''
  }));

  res.json({ success: true, tickets: [...fromChats, ...fromTickets] });
});

// ============= CUSTOMER SUPPORT APIS =============

// Store support messages (use database in production)
const supportChats = {};

// Get or Create Support Chat
app.get('/api/support/chat/:userId', (req, res) => {
  const { userId } = req.params;

  if (!supportChats[userId]) {
    supportChats[userId] = {
      userId,
      messages: [
        {
          id: 1,
          sender: 'admin',
          text: 'Hello! How can we help you today?',
          timestamp: new Date(),
          status: 'read'
        }
      ],
      createdAt: new Date()
    };
  }

  res.json({
    success: true,
    chat: supportChats[userId]
  });
});

// Send Support Message
app.post('/api/support/message', (req, res) => {
  const { userId, text, sender } = req.body;

  if (!userId || !text) {
    return res.status(400).json({
      success: false,
      message: 'UserId and message text are required'
    });
  }

  if (!supportChats[userId]) {
    supportChats[userId] = {
      userId,
      messages: [],
      createdAt: new Date()
    };
  }

  const newMessage = {
    id: supportChats[userId].messages.length + 1,
    sender: sender || 'user',
    text,
    timestamp: new Date(),
    status: sender === 'admin' ? 'read' : 'sent'
  };

  supportChats[userId].messages.push(newMessage);

  // Auto-respond from admin after 2 seconds (for demo)
  if (sender !== 'admin') {
    setTimeout(() => {
      const adminResponse = {
        id: supportChats[userId].messages.length + 1,
        sender: 'admin',
        text: 'Thanks for your message. Our team will get back to you shortly!',
        timestamp: new Date(),
        status: 'read'
      };
      supportChats[userId].messages.push(adminResponse);
    }, 2000);
  }

  res.json({
    success: true,
    message: 'Message sent successfully',
    data: newMessage
  });
});

// Get Support Tickets for User
app.get('/api/support/tickets/:userId', (req, res) => {
  const { userId } = req.params;

  res.json({
    success: true,
    tickets: [
      {
        id: 'TKT001',
        subject: 'Order not received',
        status: 'open',
        createdAt: '2024-04-15',
        messages: 5
      },
      {
        id: 'TKT002',
        subject: 'Product quality issue',
        status: 'resolved',
        createdAt: '2024-04-10',
        messages: 8
      }
    ]
  });
});

// (Removed old duplicate /api/change-password without login - it blocked the real one below)

// ============= ORDERS APIS =============

// Name shown for orders of sample products (they have no seller account)
const seller_fallback = (items) => (items.find(i => i.artisan) || {}).artisan || null;

// Shared rules for changing an order's status (used by seller and admin)
const ORDER_STATUSES = ['processing', 'shipped', 'delivered', 'cancelled'];
const applyOrderStatus = (db, order, status) => {
  if (!ORDER_STATUSES.includes(status)) return `status must be one of: ${ORDER_STATUSES.join(', ')}`;
  if (['delivered', 'cancelled'].includes(order.status)) return `This order is already ${order.status} and can't be changed.`;
  if (status === order.status) return null;

  // Cancelled -> give the stock back to the seller's products
  if (status === 'cancelled') {
    for (const item of order.items || []) {
      const product = (db.products || []).find(p => p.id === String(item.id));
      if (product) product.stock += (Number(item.quantity) || 1);
    }
  }
  order.status = status;
  order.statusHistory = [...(order.statusHistory || []), { status, date: new Date().toISOString() }];
  if (status === 'delivered') order.deliveryDate = new Date().toISOString();
  return null;
};


// Create an Order
app.post('/api/orders', authenticateToken, (req, res) => {
  try {
    const { items, total, address, paymentMethod, seller } = req.body;
    const userId = req.user.id;

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Order must contain items' });
    }

    const db = readDatabase();

    // INVENTORY: check stock of seller products first (sample products have no stock tracking)
    for (const item of items) {
      const product = (db.products || []).find(p => p.id === String(item.id));
      if (!product) continue;
      const qty = Number(item.quantity) || 1;
      if (product.status !== 'approved') {
        return res.status(400).json({ success: false, message: `"${product.name}" is no longer available.` });
      }
      if (product.stock < qty) {
        return res.status(400).json({
          success: false,
          message: product.stock === 0
            ? `"${product.name}" is out of stock.`
            : `Only ${product.stock} left of "${product.name}". Please reduce the quantity.`
        });
      }
    }
    // All good -> reduce stock automatically
    for (const item of items) {
      const product = (db.products || []).find(p => p.id === String(item.id));
      if (product) product.stock -= (Number(item.quantity) || 1);
    }

    // Keep the order small: don't store big photos inside every order
    const orderItems = items.map(({ image, ...rest }) => ({
      ...rest,
      image: typeof image === 'string' && image.startsWith('data:') ? null : image
    }));

    // One order PER SELLER, so each seller processes only their own products.
    // Sample products (no seller account) go into an order with sellerId = null (handled by admin).
    const groups = {};
    for (const item of orderItems) {
      const product = (db.products || []).find(p => p.id === String(item.id));
      const sellerId = product ? product.sellerId : null;
      const key = sellerId || 'store';
      (groups[key] = groups[key] || { sellerId, items: [] }).items.push(item);
    }

    if (!db.orders) db.orders = [];
    const now = Date.now();
    const groupList = Object.values(groups);
    const createdOrders = groupList.map((group, index) => {
      const seller = group.sellerId ? db.sellers.find(sl => sl.id === group.sellerId) : null;
      const groupTotal = group.items.reduce(
        (sum, i) => sum + (Number(String(i.price).replace(/,/g, '')) || 0) * (Number(i.quantity) || 1), 0
      );
      return {
        id: groupList.length > 1 ? `ORD-${now}-${index + 1}` : `ORD-${now}`,
        userId,
        sellerId: group.sellerId,
        seller: seller ? seller.businessName : (seller_fallback(group.items) || 'Vividh Store'),
        date: new Date().toISOString(),
        items: group.items,
        total: groupList.length > 1 ? groupTotal : total,
        address,
        paymentMethod,
        status: 'processing',
        statusHistory: [{ status: 'processing', date: new Date().toISOString() }]
      };
    });

    db.orders.push(...createdOrders);
    writeDatabase(db);

    res.status(201).json({
      success: true,
      message: createdOrders.length > 1
        ? `Order placed (split into ${createdOrders.length} orders, one per seller)`
        : 'Order created successfully',
      order: createdOrders[0],
      orders: createdOrders
    });
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({ success: false, message: 'Failed to create order' });
  }
});

// Get one order (customer invoice) - only the customer who placed it
app.get('/api/orders/:orderId', authenticateToken, (req, res) => {
  const db = readDatabase();
  const order = (db.orders || []).find(o => o.id === req.params.orderId);
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  if (order.userId !== req.user.id && order.sellerId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Not your order' });
  }
  const customer = (db.users || []).find(u => u.id === order.userId);
  res.json({ success: true, order, customer: customer ? { name: customer.name, email: customer.email, phone: customer.phone } : null });
});

// Get User Orders
app.get('/api/orders/user/:userId', authenticateToken, (req, res) => {
  try {
    if (req.user.id !== req.params.userId && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Unauthorized access to orders' });
    }

    const db = readDatabase();
    const userOrders = (db.orders || []).filter(order => order.userId === req.params.userId);

    // Sort by date descending
    userOrders.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.status(200).json({
      success: true,
      orders: userOrders
    });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch orders' });
  }
});

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

// ============= AUTHENTICATION APIS =============

// Login
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    const db = readDatabase();
    const user = db.sellers.find(s => s.email === email) || db.users.find(u => u.email === email);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    const isValidPassword = await verifyPassword(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    const token = generateToken(user);

    res.json({
      success: true,
      message: 'Login successful',
      user: {
        id: user.id,
        name: user.name || user.businessName,
        email: user.email,
        role: user.role
      },
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed'
    });
  }
});

// Verify Token
app.get('/api/verify-token', authenticateToken, (req, res) => {
  const db = readDatabase();
  const user = db.users.find(u => u.id === req.user.id) || db.sellers.find(s => s.id === req.user.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  res.json({
    success: true,
    user: {
      id: user.id,
      name: user.name || user.businessName,
      email: user.email,
      role: user.role
    }
  });
});

// Forgot Password
app.post('/api/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      });
    }

    const db = readDatabase();
    const user = db.users.find(u => u.email === email) || db.sellers.find(s => s.email === email);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Generate temporary password
    const tempPassword = generateTempPassword();
    const hashedTempPassword = await hashPassword(tempPassword);

    // Update user password
    if (db.users.find(u => u.email === email)) {
      const userIndex = db.users.findIndex(u => u.email === email);
      db.users[userIndex].password = hashedTempPassword;
    } else {
      const sellerIndex = db.sellers.findIndex(s => s.email === email);
      db.sellers[sellerIndex].password = hashedTempPassword;
    }
    writeDatabase(db);

    // Send email with temp password
    const tempPasswordEmail = getTempPasswordTemplate(tempPassword);
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'IIMSTC - Password Reset',
      html: tempPasswordEmail
    });

    res.json({
      success: true,
      message: 'Temporary password sent to your email'
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reset password'
    });
  }
});

// Change Password
app.post('/api/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required'
      });
    }

    const db = readDatabase();
    const user = db.users.find(u => u.id === userId) || db.sellers.find(s => s.id === userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Verify current password
    const isValidPassword = await verifyPassword(currentPassword, user.password);
    if (!isValidPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Hash new password
    const hashedNewPassword = await hashPassword(newPassword);

    // Update password
    if (db.users.find(u => u.id === userId)) {
      const userIndex = db.users.findIndex(u => u.id === userId);
      db.users[userIndex].password = hashedNewPassword;
    } else {
      const sellerIndex = db.sellers.findIndex(s => s.id === userId);
      db.sellers[sellerIndex].password = hashedNewPassword;
    }
    writeDatabase(db);

    res.json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to change password'
    });
  }
});

// (Old duplicate admin routes removed - the real ones are in the ADMIN PANEL APIS section above)

// ============= COUPON MANAGEMENT APIS =============

// Get All Coupons
app.get('/api/admin/coupons', (req, res) => {
  const db = readDatabase();
  res.json({
    success: true,
    coupons: db.coupons
  });
});

// Create Coupon
app.post('/api/admin/coupons', (req, res) => {
  const { code, discountType, discountValue, expiryDate, description } = req.body;

  if (!code || !discountType || !discountValue) {
    return res.status(400).json({
      success: false,
      message: 'Code, discount type, and discount value are required'
    });
  }

  const db = readDatabase();

  // Check if coupon code already exists
  const existingCoupon = db.coupons.find(c => c.code === code);
  if (existingCoupon) {
    return res.status(400).json({
      success: false,
      message: 'Coupon code already exists'
    });
  }

  const coupon = {
    id: Date.now().toString(),
    code,
    discountType,
    discountValue: parseFloat(discountValue),
    expiryDate,
    description,
    createdAt: new Date().toISOString(),
    usedCount: 0
  };

  db.coupons.push(coupon);
  writeDatabase(db);

  res.json({
    success: true,
    message: 'Coupon created successfully',
    coupon
  });
});

// Delete Coupon
app.delete('/api/admin/coupons/:id', (req, res) => {
  const { id } = req.params;
  const db = readDatabase();

  const couponIndex = db.coupons.findIndex(c => c.id === id);
  if (couponIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'Coupon not found'
    });
  }

  db.coupons.splice(couponIndex, 1);
  writeDatabase(db);

  res.json({
    success: true,
    message: 'Coupon deleted successfully'
  });
});

// ============= SELLER DASHBOARD APIS =============

// Get Seller Products
app.get('/api/seller/products', authenticateToken, (req, res) => {
  if (req.user.role !== 'seller') {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }

  const db = readDatabase();
  const products = db.products.filter(p => p.sellerId === req.user.id);

  res.json({
    success: true,
    products
  });
});

// Add Product
app.post('/api/seller/products', authenticateToken, (req, res) => {
  if (req.user.role !== 'seller') {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }

  const { name, description, price, stock, category, images } = req.body;

  // Note: !price was also true for 0, so use explicit checks
  if (!name || price === undefined || price === '' || stock === undefined || stock === '') {
    return res.status(400).json({
      success: false,
      message: 'Name, price, and stock are required'
    });
  }

  const db = readDatabase();
  const product = {
    id: Date.now().toString(),
    sellerId: req.user.id,
    name,
    description,
    price: parseFloat(price),
    stock: parseInt(stock),
    category,
    images: images || [],
    status: 'pending',
    createdAt: new Date().toISOString()
  };

  db.products.push(product);
  writeDatabase(db);

  res.json({
    success: true,
    message: 'Product added successfully',
    product
  });
});

// Seller: orders for this seller's products
app.get('/api/seller/orders', authenticateToken, (req, res) => {
  if (req.user.role !== 'seller') return res.status(403).json({ success: false, message: 'Access denied' });
  const db = readDatabase();
  const orders = (db.orders || [])
    .filter(o => o.sellerId === req.user.id)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map(o => {
      const customer = (db.users || []).find(u => u.id === o.userId);
      return {
        id: o.id,
        customer: customer ? customer.name : 'Customer',
        items: (o.items || []).map(i => `${i.title || i.name} x ${i.quantity || 1}`).join(', '),
        amount: o.total,
        address: o.address ? [o.address.addressLine, o.address.city, o.address.zipcode].filter(Boolean).join(', ') : '',
        paymentMethod: o.paymentMethod || '',
        status: o.status,
        date: new Date(o.date).toLocaleDateString()
      };
    });
  res.json({ success: true, orders });
});

// Seller: change status of their own order  processing -> shipped -> delivered  (or cancelled)
app.post('/api/seller/order-status', authenticateToken, (req, res) => {
  if (req.user.role !== 'seller') return res.status(403).json({ success: false, message: 'Access denied' });
  const { orderId, status } = req.body;
  const db = readDatabase();
  const order = (db.orders || []).find(o => o.id === orderId && o.sellerId === req.user.id);
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  const error = applyOrderStatus(db, order, status);
  if (error) return res.status(400).json({ success: false, message: error });
  writeDatabase(db);
  res.json({ success: true, message: `Order marked as ${order.status}` });
});

// Seller: add stock to one of their products
app.post('/api/seller/products/:id/add-stock', authenticateToken, (req, res) => {
  if (req.user.role !== 'seller') {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  const qty = parseInt(req.body.quantity, 10);
  if (!qty || qty < 1) {
    return res.status(400).json({ success: false, message: 'Enter a quantity of 1 or more' });
  }
  const db = readDatabase();
  const product = db.products.find(p => p.id === req.params.id && p.sellerId === req.user.id);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  product.stock = (Number(product.stock) || 0) + qty;
  writeDatabase(db);
  res.json({ success: true, message: `Stock updated to ${product.stock}`, product });
});

// Update Product
app.put('/api/seller/products/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'seller') {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }

  const { id } = req.params;
  const updates = req.body;

  const db = readDatabase();
  const productIndex = db.products.findIndex(p => p.id === id && p.sellerId === req.user.id);

  if (productIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  const allowedUpdates = ['name', 'description', 'price', 'stock', 'category', 'images'];
  allowedUpdates.forEach(field => {
    if (updates[field] !== undefined) {
      if (field === 'price') {
        db.products[productIndex][field] = parseFloat(updates[field]);
      } else if (field === 'stock') {
        db.products[productIndex][field] = parseInt(updates[field]);
      } else {
        db.products[productIndex][field] = updates[field];
      }
    }
  });

  writeDatabase(db);

  res.json({
    success: true,
    message: 'Product updated successfully',
    product: db.products[productIndex]
  });
});

// Delete Product
app.delete('/api/seller/products/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'seller') {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }

  const { id } = req.params;
  const db = readDatabase();

  const productIndex = db.products.findIndex(p => p.id === id && p.sellerId === req.user.id);
  if (productIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  db.products.splice(productIndex, 1);
  writeDatabase(db);

  res.json({
    success: true,
    message: 'Product deleted successfully'
  });
});

// ============= COUPON VALIDATION APIS =============

// Validate Coupon
app.post('/api/validate-coupon', (req, res) => {
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({
      success: false,
      message: 'Coupon code is required'
    });
  }

  const db = readDatabase();
  const coupon = db.coupons.find(c => c.code === code);

  if (!coupon) {
    return res.status(404).json({
      success: false,
      message: 'Invalid coupon code'
    });
  }

  // Check expiry
  if (coupon.expiryDate && new Date(coupon.expiryDate) < new Date()) {
    return res.status(400).json({
      success: false,
      message: 'Coupon has expired'
    });
  }

  res.json({
    success: true,
    coupon: {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      description: coupon.description
    }
  });
});

// Apply Coupon
app.post('/api/apply-coupon', (req, res) => {
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({
      success: false,
      message: 'Coupon code is required'
    });
  }

  const db = readDatabase();
  const couponIndex = db.coupons.findIndex(c => c.code === code);

  if (couponIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'Invalid coupon code'
    });
  }

  db.coupons[couponIndex].usedCount += 1;
  writeDatabase(db);

  res.json({
    success: true,
    message: 'Coupon applied successfully'
  });
});

function getTempPasswordTemplate(tempPassword) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f5f5f5; }
            .container { max-width: 500px; margin: 20px auto; background: white; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; }
            .content { padding: 30px; }
            .password-box { background: #f0f4ff; border: 2px solid #667eea; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0; }
            .password-code { font-size: 24px; font-weight: bold; color: #667eea; letter-spacing: 2px; }
            .footer { background: #f9f9f9; padding: 20px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #eee; }
            .warning { font-size: 12px; color: #999; margin-top: 10px; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h2>IIMSTC - Password Reset</h2>
            </div>
            <div class="content">
                <p>Hello,</p>
                <p>You have requested a password reset. Use the temporary password below to login:</p>
                <div class="password-box">
                    <div class="password-code">${tempPassword}</div>
                </div>
                <p>Please change your password immediately after logging in for security.</p>
                <p class="warning">⚠️ This temporary password will expire. Please use it to login and set a new password.</p>
            </div>
            <div class="footer">
                <p>If you didn't request this, please ignore this email.</p>
                <p>&copy; 2024 IIMSTC. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
  `;
}

// ============= PRODUCT APPROVAL + MARKETPLACE =============
// Convert a saved product into the shape the Marketplace cards use
const toMarketplaceItem = (product, db) => {
  const seller = db.sellers.find(s => s.id === product.sellerId);
  return {
    id: product.id,
    title: product.name,
    description: product.description || '',
    artisan: seller ? seller.businessName : 'Local Artisan',
    location: (seller && seller.address) || 'India',
    price: Number(product.price).toLocaleString('en-IN'), // cart expects text like "12,500"
    stock: product.stock,
    image: (product.images && product.images[0]) || '/images/1.png'
  };
};

// Marketplace: only APPROVED products, newest first
app.get('/api/products', (req, res) => {
  const db = readDatabase();
  const products = (db.products || [])
    .filter(p => p.status === 'approved')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(p => toMarketplaceItem(p, db));
  res.json({ success: true, products });
});

// One approved product (for the product details page)
app.get('/api/products/:id', (req, res) => {
  const db = readDatabase();
  const product = (db.products || []).find(p => p.id === req.params.id && p.status === 'approved');
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
  res.json({ success: true, product: toMarketplaceItem(product, db) });
});

// Admin: all seller products with their status
app.get('/api/admin/products', (req, res) => {
  const db = readDatabase();
  const products = (db.products || [])
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(p => {
      const seller = db.sellers.find(s => s.id === p.sellerId);
      return {
        id: p.id,
        name: p.name,
        seller: seller ? seller.businessName : 'Unknown seller',
        price: p.price,
        stock: p.stock,
        image: (p.images && p.images[0]) || null,
        status: p.status,
        date: new Date(p.createdAt).toLocaleDateString()
      };
    });
  res.json({ success: true, products });
});

// Admin: approve or reject a product
app.post('/api/admin/product-action', (req, res) => {
  const { productId, action } = req.body;
  if (!productId || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({ success: false, message: 'productId and action (approve | reject) are required' });
  }
  const db = readDatabase();
  const product = (db.products || []).find(p => p.id === String(productId));
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  product.status = action === 'approve' ? 'approved' : 'rejected';
  writeDatabase(db);
  res.json({ success: true, message: `Product ${product.status}`, product });
});

// ============= VOICE: TRANSLATE TO ENGLISH =============
// Long speech is split into small pieces, each piece is translated, then joined back.
// (One big request was rejected by Google, and the backup only accepts 500 characters,
//  so long descriptions were getting cut off.)
const splitIntoChunks = (text, maxLen = 400) => {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const chunks = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxLen && current) {
      chunks.push(current.trim());
      current = word;
    } else {
      current += ' ' + word;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
};

const translateChunk = async (chunk, sl) => {
  // 1st try: Google Translate public endpoint
  try {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&tl=en'
      + `&sl=${sl}&q=${encodeURIComponent(chunk)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (r.ok) {
      const data = await r.json();
      const translated = (data[0] || []).map(part => part[0]).join('').trim();
      if (translated) return translated;
    }
  } catch (e) {
    console.warn('Google translate failed:', e.message);
  }

  // 2nd try: MyMemory free API (backup)
  try {
    const pair = `${sl === 'auto' ? 'kn' : sl}|en`;
    const url = `https://api.mymemory.translated.net/get?langpair=${pair}&q=${encodeURIComponent(chunk)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const data = await r.json();
    const translated = data?.responseData?.translatedText?.trim();
    if (translated) return translated;
  } catch (e) {
    console.warn('MyMemory translate failed:', e.message);
  }

  return null;
};

app.post('/api/translate', async (req, res) => {
  const { text, source } = req.body;
  if (!text || !text.trim()) {
    return res.status(400).json({ success: false, message: 'No text to translate' });
  }
  const sl = ['kn', 'ta', 'hi', 'te', 'ml', 'en'].includes(source) ? source : 'auto';

  const chunks = splitIntoChunks(text);
  const results = [];
  for (const chunk of chunks) {
    const translated = await translateChunk(chunk, sl);
    if (!translated) {
      return res.status(502).json({ success: false, message: 'Translation service unavailable. Check internet connection.' });
    }
    results.push(translated);
  }

  console.log(`🌐 Translated ${text.length} characters in ${chunks.length} part(s)`);
  res.json({ success: true, translated: results.join(' ') });
});

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📧 Email Service: ${process.env.EMAIL_SERVICE}`);
});
