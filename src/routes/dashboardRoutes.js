const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.render('dashboard/app');
});

router.get('/login', (req, res) => {
  res.render('dashboard/login');
});

router.get('/register', (req, res) => {
  res.render('dashboard/register');
});

router.get('/*', (req, res) => {
  res.render('dashboard/app');
});

module.exports = router;
