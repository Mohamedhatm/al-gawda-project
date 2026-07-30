const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// ============================================================
// MIDDLEWARE
// ============================================================
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============================================================
// DATA FOLDER & HELPERS
// ============================================================
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

function readFile(filename) {
    try {
        const file = path.join(dataDir, filename);
        if (fs.existsSync(file)) {
            return JSON.parse(fs.readFileSync(file, 'utf8'));
        }
        return [];
    } catch (error) {
        console.error(`Error reading ${filename}:`, error);
        return [];
    }
}

function writeFile(filename, data) {
    try {
        fs.writeFileSync(path.join(dataDir, filename), JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (error) {
        console.error(`Error writing ${filename}:`, error);
        return false;
    }
}

// ============================================================
// USERS - INIT ADMIN
// ============================================================
const usersFile = 'users.json';

function initAdmin() {
    const users = readFile(usersFile);
    const adminExists = users.find(u => u.role === 'admin');
    
    if (!adminExists) {
        const hashedPassword = bcrypt.hashSync(process.env.ADMIN_PASSWORD || '123456', 10);
        const adminUser = {
            id: Date.now(),
            name: 'Admin',
            email: process.env.ADMIN_EMAIL || 'admin@site.com',
            password: hashedPassword,
            role: 'admin',
            createdAt: new Date().toISOString()
        };
        users.push(adminUser);
        writeFile(usersFile, users);
        console.log('✅ Admin user created successfully');
        console.log(`📧 Email: ${adminUser.email}`);
        console.log(`🔑 Password: ${process.env.ADMIN_PASSWORD || '123456'}`);
    } else {
        console.log('✅ Admin user already exists');
    }
}
initAdmin();

// ============================================================
// AUTH ROUTES
// ============================================================

// REGISTER
app.post('/api/register', (req, res) => {
    console.log('📝 Register request received:', req.body);
    
    const { name, email, password } = req.body;
    
    if (!name || !email || !password) {
        return res.status(400).json({ 
            success: false, 
            message: 'جميع الحقول مطلوبة' 
        });
    }
    
    let users = readFile(usersFile);
    
    if (users.find(u => u.email === email)) {
        return res.status(400).json({ 
            success: false, 
            message: 'البريد الإلكتروني مستخدم بالفعل' 
        });
    }
    
    const hashedPassword = bcrypt.hashSync(password, 10);
    
    const newUser = {
        id: Date.now(),
        name,
        email,
        password: hashedPassword,
        role: users.length === 0 ? 'admin' : 'user',
        createdAt: new Date().toISOString()
    };
    
    users.push(newUser);
    writeFile(usersFile, users);
    
    console.log('✅ User registered:', newUser.email);
    
    res.json({ 
        success: true, 
        message: '✅ تم التسجيل بنجاح',
        user: { 
            id: newUser.id, 
            name: newUser.name, 
            email: newUser.email, 
            role: newUser.role 
        }
    });
});

// LOGIN
app.post('/api/login', (req, res) => {
    console.log('🔐 Login request received:', req.body);
    
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ 
            success: false, 
            message: 'البريد وكلمة المرور مطلوبين' 
        });
    }
    
    const users = readFile(usersFile);
    const user = users.find(u => u.email === email);
    
    if (!user) {
        console.log('❌ User not found:', email);
        return res.status(401).json({ 
            success: false, 
            message: '❌ البريد الإلكتروني غير صحيح' 
        });
    }
    
    if (!bcrypt.compareSync(password, user.password)) {
        console.log('❌ Wrong password for:', email);
        return res.status(401).json({ 
            success: false, 
            message: '❌ كلمة المرور غير صحيحة' 
        });
    }
    
    console.log('✅ Login successful:', email);
    
    res.json({
        success: true,
        message: '✅ تم تسجيل الدخول بنجاح',
        user: { 
            id: user.id, 
            name: user.name, 
            email: user.email, 
            role: user.role 
        }
    });
});

// GET ALL USERS
app.get('/api/users', (req, res) => {
    const users = readFile(usersFile);
    res.json({ 
        success: true, 
        users: users.map(u => ({ 
            id: u.id, 
            name: u.name, 
            email: u.email, 
            role: u.role, 
            createdAt: u.createdAt 
        }))
    });
});

// DELETE USER
app.delete('/api/users/:id', (req, res) => {
    const { id } = req.params;
    let users = readFile(usersFile);
    const filtered = users.filter(u => u.id !== parseInt(id));
    
    if (filtered.length === users.length) {
        return res.status(404).json({ 
            success: false, 
            message: 'المستخدم غير موجود' 
        });
    }
    
    writeFile(usersFile, filtered);
    res.json({ success: true, message: '✅ تم حذف المستخدم' });
});

// UPDATE USER ROLE
app.put('/api/users/:id', (req, res) => {
    const { id } = req.params;
    const { role } = req.body;
    let users = readFile(usersFile);
    const index = users.findIndex(u => u.id === parseInt(id));
    
    if (index === -1) {
        return res.status(404).json({ 
            success: false, 
            message: 'المستخدم غير موجود' 
        });
    }
    
    users[index].role = role;
    writeFile(usersFile, users);
    res.json({ success: true, message: '✅ تم تحديث الصلاحية' });
});

// ============================================================
// MESSAGES ROUTES
// ============================================================
const messagesFile = 'messages.json';

// GET ALL MESSAGES
app.get('/api/messages', (req, res) => {
    const messages = readFile(messagesFile);
    res.json({ success: true, messages });
});

// GET SINGLE MESSAGE
app.get('/api/messages/:id', (req, res) => {
    const { id } = req.params;
    const messages = readFile(messagesFile);
    const message = messages.find(m => m.id === parseInt(id));
    
    if (!message) {
        return res.status(404).json({ 
            success: false, 
            message: 'الرسالة غير موجودة' 
        });
    }
    
    res.json({ success: true, message });
});

// CONTACT FORM
app.post('/api/contact', async (req, res) => {
    console.log('📩 Contact form received:', req.body);
    
    try {
        const { name, email, phone, product, message } = req.body;
        
        if (!name || !email || !phone || !message) {
            return res.status(400).json({ 
                success: false, 
                message: '❌ جميع الحقول مطلوبة' 
            });
        }
        
        const messages = readFile(messagesFile);
        const newMessage = {
            id: Date.now(),
            name,
            email,
            phone,
            product: product || 'غير محدد',
            message,
            date: new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' }),
            read: false
        };
        
        messages.push(newMessage);
        writeFile(messagesFile, messages);
        console.log('✅ Message saved:', newMessage.id);
        
        // إرسال إيميل (اختياري)
        sendEmail({ name, email, phone, product: product || 'غير محدد', message });
        
        res.json({ 
            success: true, 
            message: '✅ تم إرسال طلبك بنجاح!' 
        });
        
    } catch (error) {
        console.error('❌ Contact error:', error);
        res.status(500).json({ 
            success: false, 
            message: '❌ حدث خطأ، حاول مرة أخرى' 
        });
    }
});

// MARK MESSAGE AS READ
app.put('/api/messages/:id', (req, res) => {
    const { id } = req.params;
    const messages = readFile(messagesFile);
    const index = messages.findIndex(m => m.id === parseInt(id));
    
    if (index === -1) {
        return res.status(404).json({ 
            success: false, 
            message: 'الرسالة غير موجودة' 
        });
    }
    
    messages[index].read = true;
    writeFile(messagesFile, messages);
    res.json({ success: true, message: '✅ تم تحديث الحالة' });
});

// DELETE MESSAGE
app.delete('/api/messages/:id', (req, res) => {
    const { id } = req.params;
    let messages = readFile(messagesFile);
    const filtered = messages.filter(m => m.id !== parseInt(id));
    
    if (filtered.length === messages.length) {
        return res.status(404).json({ 
            success: false, 
            message: 'الرسالة غير موجودة' 
        });
    }
    
    writeFile(messagesFile, filtered);
    res.json({ success: true, message: '✅ تم حذف الرسالة' });
});

// DELETE ALL MESSAGES
app.delete('/api/messages', (req, res) => {
    writeFile(messagesFile, []);
    res.json({ success: true, message: '✅ تم حذف جميع الرسائل' });
});

// ============================================================
// PRODUCTS ROUTES
// ============================================================
const productsFile = 'products.json';

// GET ALL PRODUCTS
app.get('/api/products', (req, res) => {
    const products = readFile(productsFile);
    res.json({ success: true, products });
});

// ADD PRODUCT
app.post('/api/products', (req, res) => {
    const { name, description, price, image, category } = req.body;
    
    if (!name || !description) {
        return res.status(400).json({ 
            success: false, 
            message: 'الاسم والوصف مطلوبين' 
        });
    }
    
    const products = readFile(productsFile);
    const newProduct = {
        id: Date.now(),
        name,
        description,
        price: price || '0',
        image: image || 'default.jpg',
        category: category || 'عام',
        createdAt: new Date().toISOString()
    };
    
    products.push(newProduct);
    writeFile(productsFile, products);
    res.json({ success: true, message: '✅ تم إضافة المنتج', product: newProduct });
});

// UPDATE PRODUCT
app.put('/api/products/:id', (req, res) => {
    const { id } = req.params;
    const { name, description, price, image, category } = req.body;
    let products = readFile(productsFile);
    const index = products.findIndex(p => p.id === parseInt(id));
    
    if (index === -1) {
        return res.status(404).json({ 
            success: false, 
            message: 'المنتج غير موجود' 
        });
    }
    
    products[index] = { ...products[index], name, description, price, image, category };
    writeFile(productsFile, products);
    res.json({ success: true, message: '✅ تم تحديث المنتج' });
});

// DELETE PRODUCT
app.delete('/api/products/:id', (req, res) => {
    const { id } = req.params;
    let products = readFile(productsFile);
    const filtered = products.filter(p => p.id !== parseInt(id));
    
    if (filtered.length === products.length) {
        return res.status(404).json({ 
            success: false, 
            message: 'المنتج غير موجود' 
        });
    }
    
    writeFile(productsFile, filtered);
    res.json({ success: true, message: '✅ تم حذف المنتج' });
});

// ============================================================
// GALLERY ROUTES
// ============================================================
const galleryFile = 'gallery.json';

// GET ALL GALLERY
app.get('/api/gallery', (req, res) => {
    const gallery = readFile(galleryFile);
    res.json({ success: true, gallery });
});

// ADD GALLERY IMAGE
app.post('/api/gallery', (req, res) => {
    const { image, title } = req.body;
    
    if (!image) {
        return res.status(400).json({ 
            success: false, 
            message: 'الصورة مطلوبة' 
        });
    }
    
    const gallery = readFile(galleryFile);
    const newImage = {
        id: Date.now(),
        image,
        title: title || 'صورة',
        createdAt: new Date().toISOString()
    };
    
    gallery.push(newImage);
    writeFile(galleryFile, gallery);
    res.json({ success: true, message: '✅ تم إضافة الصورة', image: newImage });
});

// DELETE GALLERY IMAGE
app.delete('/api/gallery/:id', (req, res) => {
    const { id } = req.params;
    let gallery = readFile(galleryFile);
    const filtered = gallery.filter(g => g.id !== parseInt(id));
    
    if (filtered.length === gallery.length) {
        return res.status(404).json({ 
            success: false, 
            message: 'الصورة غير موجودة' 
        });
    }
    
    writeFile(galleryFile, filtered);
    res.json({ success: true, message: '✅ تم حذف الصورة' });
});

// ============================================================
// REVIEWS ROUTES
// ============================================================
const reviewsFile = 'reviews.json';

// GET ALL REVIEWS
app.get('/api/reviews', (req, res) => {
    const reviews = readFile(reviewsFile);
    res.json({ success: true, reviews });
});

// ADD REVIEW
app.post('/api/reviews', (req, res) => {
    const { name, rating, comment } = req.body;
    
    if (!name || !rating || !comment) {
        return res.status(400).json({ 
            success: false, 
            message: 'جميع الحقول مطلوبة' 
        });
    }
    
    const reviews = readFile(reviewsFile);
    const newReview = {
        id: Date.now(),
        name,
        rating: parseInt(rating),
        comment,
        date: new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' }),
        approved: false
    };
    
    reviews.push(newReview);
    writeFile(reviewsFile, reviews);
    res.json({ success: true, message: '✅ تم إضافة التقييم', review: newReview });
});

// UPDATE REVIEW (Approve/Reject)
app.put('/api/reviews/:id', (req, res) => {
    const { id } = req.params;
    const { approved } = req.body;
    let reviews = readFile(reviewsFile);
    const index = reviews.findIndex(r => r.id === parseInt(id));
    
    if (index === -1) {
        return res.status(404).json({ 
            success: false, 
            message: 'التقييم غير موجود' 
        });
    }
    
    reviews[index].approved = approved;
    writeFile(reviewsFile, reviews);
    res.json({ success: true, message: '✅ تم تحديث التقييم' });
});

// DELETE REVIEW
app.delete('/api/reviews/:id', (req, res) => {
    const { id } = req.params;
    let reviews = readFile(reviewsFile);
    const filtered = reviews.filter(r => r.id !== parseInt(id));
    
    if (filtered.length === reviews.length) {
        return res.status(404).json({ 
            success: false, 
            message: 'التقييم غير موجود' 
        });
    }
    
    writeFile(reviewsFile, filtered);
    res.json({ success: true, message: '✅ تم حذف التقييم' });
});

// ============================================================
// SETTINGS ROUTES
// ============================================================
const settingsFile = 'settings.json';

// GET SETTINGS
app.get('/api/settings', (req, res) => {
    let settings = readFile(settingsFile);
    
    if (settings.length === 0) {
        const defaultSettings = {
            id: 1,
            siteName: 'شركة الجودة للاستيراد والتصدير',
            email: 'info@al-gawda.com',
            phone: '+20123456789',
            whatsapp: '+20123456789',
            facebook: 'https://facebook.com',
            instagram: 'https://instagram.com',
            address: 'مصر',
            aboutText: 'نحن شركة متخصصة في تصدير الليمون الأسود المجفف بأعلى معايير الجودة العالمية.'
        };
        writeFile(settingsFile, [defaultSettings]);
        return res.json({ success: true, settings: defaultSettings });
    }
    
    res.json({ success: true, settings: settings[0] });
});

// UPDATE SETTINGS
app.put('/api/settings', (req, res) => {
    const { siteName, email, phone, whatsapp, facebook, instagram, address, aboutText } = req.body;
    let settings = readFile(settingsFile);
    
    if (settings.length === 0) {
        settings = [{ id: 1 }];
    }
    
    settings[0] = {
        id: 1,
        siteName: siteName || settings[0].siteName,
        email: email || settings[0].email,
        phone: phone || settings[0].phone,
        whatsapp: whatsapp || settings[0].whatsapp,
        facebook: facebook || settings[0].facebook,
        instagram: instagram || settings[0].instagram,
        address: address || settings[0].address,
        aboutText: aboutText || settings[0].aboutText
    };
    
    writeFile(settingsFile, settings);
    res.json({ success: true, message: '✅ تم تحديث الإعدادات', settings: settings[0] });
});

// ============================================================
// EMAIL FUNCTION (معدلة - لا توقف السيرفر لو الإيميل مش مفعل)
// ============================================================
async function sendEmail(formData) {
    try {
        // لو مش مفعل الإيميل، اطبع في الكونسول بس
        if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
            console.log('⚠️ Email not configured, skipping...');
            console.log('📩 Message data:', formData);
            return false;
        }
        
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
        
        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: process.env.EMAIL_USER,
            subject: `📩 طلب جديد من ${formData.name}`,
            html: `
                <div style="direction:rtl;font-family:'Cairo',sans-serif;max-width:600px;margin:auto;padding:20px;border:1px solid #e8f5e9;border-radius:16px;">
                    <h2 style="color:#2E7D32;">🌿 شركة الجودة للاستيراد والتصدير</h2>
                    <h3 style="color:#D4AF37;">📩 طلب جديد</h3>
                    <hr>
                    <p><strong>👤 الاسم:</strong> ${formData.name}</p>
                    <p><strong>📧 البريد الإلكتروني:</strong> ${formData.email}</p>
                    <p><strong>📞 رقم الهاتف:</strong> ${formData.phone}</p>
                    <p><strong>📦 المنتج:</strong> ${formData.product}</p>
                    <p><strong>📝 تفاصيل الطلب:</strong></p>
                    <p style="background:#f8fdf8;padding:15px;border-radius:12px;border-right:4px solid #2E7D32;">${formData.message}</p>
                    <hr>
                    <p style="color:#888;font-size:14px;">تم إرسال هذا الطلب من موقع شركة الجودة للاستيراد والتصدير</p>
                </div>
            `
        });
        console.log('✅ Email sent successfully');
        return true;
    } catch (error) {
        console.error('❌ Email error:', error.message);
        return false;
    }
}

// ============================================================
// SERVE WELCOME PAGE
// ============================================================
app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>شركة الجودة - Backend</title>
            <style>
                body {
                    font-family: 'Cairo', sans-serif;
                    background: linear-gradient(135deg, #1a2e1a, #2E7D32);
                    min-height: 100vh;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    margin: 0;
                    padding: 20px;
                    color: #fff;
                }
                .container {
                    text-align: center;
                    max-width: 600px;
                    background: rgba(255,255,255,0.1);
                    padding: 50px 40px;
                    border-radius: 24px;
                    backdrop-filter: blur(10px);
                    box-shadow: 0 20px 60px rgba(0,0,0,0.3);
                }
                .logo { font-size: 64px; margin-bottom: 20px; }
                h1 { font-size: 32px; font-weight: 800; margin-bottom: 10px; }
                .sub { font-size: 18px; opacity: 0.9; margin-bottom: 30px; }
                .status {
                    display: inline-block;
                    background: #4CAF50;
                    padding: 8px 25px;
                    border-radius: 50px;
                    font-weight: 600;
                    font-size: 14px;
                    margin-bottom: 25px;
                }
                .btn {
                    display: inline-block;
                    padding: 12px 30px;
                    border-radius: 50px;
                    background: #D4AF37;
                    color: #1a2e1a;
                    font-weight: 700;
                    text-decoration: none;
                    transition: 0.3s;
                    margin: 5px;
                }
                .btn:hover { transform: scale(1.05); background: #fff; }
                .btn-outline {
                    background: transparent;
                    color: #fff;
                    border: 2px solid #D4AF37;
                }
                .btn-outline:hover { background: #D4AF37; color: #1a2e1a; }
                .footer { margin-top: 30px; opacity: 0.5; font-size: 12px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="logo">🌿</div>
                <span class="status">🟢 ONLINE</span>
                <h1>شركة الجودة للاستيراد والتصدير</h1>
                <p class="sub">🚀 Backend يعمل بنجاح</p>
                <div>
                    <a href="/dashboard" class="btn">📊 لوحة التحكم</a>
                    <a href="/api/test" target="_blank" class="btn btn-outline">🧪 اختبار API</a>
                </div>
                <div class="footer">© 2026 شركة الجودة للاستيراد والتصدير</div>
            </div>
        </body>
        </html>
    `);
});

// ============================================================
// SERVE LOGIN PAGE
// ============================================================
app.get('/login', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>تسجيل الدخول - شركة الجودة</title>
            <style>
                body {
                    font-family: 'Cairo', sans-serif;
                    background: linear-gradient(135deg, #1a2e1a, #2E7D32);
                    min-height: 100vh;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    margin: 0;
                    padding: 20px;
                }
                .card {
                    background: #fff;
                    border-radius: 24px;
                    padding: 40px 35px;
                    max-width: 400px;
                    width: 100%;
                    box-shadow: 0 20px 60px rgba(0,0,0,0.4);
                    text-align: center;
                }
                .card .logo { font-size: 48px; margin-bottom: 15px; }
                .card h2 { color: #2E7D32; font-weight: 800; font-size: 24px; }
                .card .sub { color: #888; font-size: 14px; margin-bottom: 25px; }
                .card input {
                    width: 100%;
                    padding: 12px 16px;
                    border: 2px solid #e8f5e9;
                    border-radius: 12px;
                    font-size: 14px;
                    margin-bottom: 12px;
                    font-family: 'Cairo', sans-serif;
                }
                .card input:focus {
                    border-color: #2E7D32;
                    outline: none;
                    box-shadow: 0 0 0 4px rgba(46,125,50,0.1);
                }
                .card .btn {
                    width: 100%;
                    padding: 12px;
                    background: #2E7D32;
                    color: #fff;
                    border: none;
                    border-radius: 12px;
                    font-weight: 700;
                    font-size: 16px;
                    cursor: pointer;
                    transition: 0.3s;
                    font-family: 'Cairo', sans-serif;
                }
                .card .btn:hover { background: #1B5E20; transform: scale(1.02); }
                .card .info {
                    margin-top: 20px;
                    background: #f8fdf8;
                    padding: 15px;
                    border-radius: 12px;
                    font-size: 13px;
                    color: #555;
                }
                .card .info strong { color: #2E7D32; }
                .card .back {
                    display: inline-block;
                    margin-top: 15px;
                    color: #2E7D32;
                    text-decoration: none;
                    font-weight: 600;
                }
                .card .back:hover { text-decoration: underline; }
                .alert {
                    padding: 12px;
                    border-radius: 12px;
                    margin-bottom: 15px;
                    font-size: 14px;
                }
                .alert-success { background: #e8f5e9; color: #2E7D32; }
                .alert-danger { background: #ffebee; color: #c62828; }
                .hidden { display: none; }
            </style>
        </head>
        <body>
            <div class="card">
                <div class="logo">🌿</div>
                <h2>تسجيل الدخول</h2>
                <p class="sub">شركة الجودة للاستيراد والتصدير</p>
                
                <div id="alert" class="hidden"></div>
                
                <form id="loginForm">
                    <input type="email" id="email" placeholder="📧 البريد الإلكتروني" value="admin@site.com" required>
                    <input type="password" id="password" placeholder="🔒 كلمة المرور" value="123456" required>
                    <button type="submit" class="btn">🚀 تسجيل الدخول</button>
                </form>
                
                <div class="info">
                    <strong>🔑 بيانات الدخول الافتراضية:</strong><br>
                    البريد: <strong>admin@site.com</strong><br>
                    كلمة المرور: <strong>123456</strong>
                </div>
                
                <a href="/" class="back">⬅️ العودة للرئيسية</a>
            </div>
            
            <script>
                document.getElementById('loginForm').addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const email = document.getElementById('email').value;
                    const password = document.getElementById('password').value;
                    const alert = document.getElementById('alert');
                    
                    alert.classList.add('hidden');
                    
                    try {
                        const response = await fetch('/api/login', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ email, password })
                        });
                        const data = await response.json();
                        
                        if (data.success) {
                            alert.className = 'alert alert-success';
                            alert.textContent = '✅ ' + data.message + ' مرحباً ' + data.user.name;
                            alert.classList.remove('hidden');
                            localStorage.setItem('user', JSON.stringify(data.user));
                            setTimeout(() => {
                                window.location.href = '/dashboard';
                            }, 1000);
                        } else {
                            alert.className = 'alert alert-danger';
                            alert.textContent = '❌ ' + data.message;
                            alert.classList.remove('hidden');
                        }
                    } catch (error) {
                        alert.className = 'alert alert-danger';
                        alert.textContent = '❌ حدث خطأ في الاتصال بالسيرفر';
                        alert.classList.remove('hidden');
                    }
                });
            </script>
        </body>
        </html>
    `);
});

// ============================================================
// SERVE DASHBOARD PAGE
// ============================================================
app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

// ============================================================
// TEST ROUTE
// ============================================================
app.get('/api/test', (req, res) => {
    res.json({ 
        message: '✅ Al Gawda Backend is running!',
        status: 'online',
        timestamp: new Date().toISOString()
    });
});

// ============================================================
// HEALTH CHECK (مهم لـ Render)
// ============================================================
app.get('/health', (req, res) => {
    res.status(200).json({ 
        status: 'OK', 
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// ============================================================
// 404 HANDLER (Must be LAST)
// ============================================================
app.use((req, res) => {
    res.status(404).json({ 
        success: false, 
        message: '❌ المسار غير موجود' 
    });
});

// ============================================================
// START SERVER
// ============================================================
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Server running on http://localhost:${PORT}`);
    console.log(`📧 Email: ${process.env.EMAIL_USER ? '✅ Configured' : '❌ Not configured'}`);
    console.log(`🔑 Admin: ${process.env.ADMIN_EMAIL} / ${process.env.ADMIN_PASSWORD}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}/dashboard`);
    console.log(`🔐 Login: http://localhost:${PORT}/login`);
    console.log(`✅ Health Check: http://localhost:${PORT}/health\n`);
});