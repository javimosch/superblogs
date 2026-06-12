require('dotenv').config();
const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const { middleware: saasbackendMiddleware } = require('saasbackend');

const app = express();

// Mount saasbackend BEFORE global body parsers (Stripe webhook requirement)
app.use('/saas', saasbackendMiddleware({
  mongodbUri: process.env.MONGODB_URI,
  corsOrigin: process.env.CORS_ORIGIN || '*',
}));

// Body parsers for our own routes
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src/views'));

// Static files
app.use('/static', express.static(path.join(__dirname, 'src/public')));

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Load models
require('./src/models');

// Load middleware
const { resolveCustomDomain } = require('./src/middleware/domainMiddleware');

// Load routes
const publicBlogRoutes = require('./src/routes/publicBlogRoutes');
const apiBlogRoutes = require('./src/routes/apiBlogRoutes');
const apiPageRoutes = require('./src/routes/apiPageRoutes');
const apiAutomationRoutes = require('./src/routes/apiAutomationRoutes');
const dashboardRoutes = require('./src/routes/dashboardRoutes');

// Custom domain resolution (checks Host header before routing)
app.use(resolveCustomDomain);

// Public blog pages (no auth)
app.use('/b', publicBlogRoutes);
app.use('/blog', publicBlogRoutes);

// API routes (JWT auth)
app.use('/api/blogs', apiBlogRoutes);
app.use('/api/blogs/:blogId/pages', apiPageRoutes);
app.use('/api/automation', apiAutomationRoutes);

// Dashboard shell (serves Vue CDN app)
app.use('/app', dashboardRoutes);

// Home redirect
app.get('/', (req, res) => {
  res.redirect('/app');
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'superblogs' });
});

// Start automation scheduler after DB connects
mongoose.connection.once('open', () => {
  const { initScheduler } = require('./src/services/schedulerService');
  initScheduler().catch(err => {
    console.error('❌ Scheduler init error:', err);
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Superblogs running on http://localhost:${PORT}`);
  console.log(`   Dashboard: http://localhost:${PORT}/app`);
  console.log(`   SaasBackend Admin: http://localhost:${PORT}/saas/admin/test`);
});
