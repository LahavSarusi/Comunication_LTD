const crypto = require('crypto');
const express = require('express');
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const validate = require('../middleware/validate');
const { createCustomerSchema } = require('../validation/customerSchemas');

const router = express.Router();

// Same date format Sequelize uses for SQLite, so the models keep reading these columns.
function toSqliteDate(date) {
  return date.toISOString().replace('T', ' ').replace('Z', ' +00:00');
}

// POST /api/customers - Insert a new customer using bound parameters (SQLi prevention)
router.post('/', validate(createCustomerSchema), async (req, res, next) => {
  try {
    const { fullName, email, phone, internetPackage, sector } = req.validatedBody;
    const id = crypto.randomUUID();
    const now = toSqliteDate(new Date());

    await sequelize.query(
      `INSERT INTO customers (id, full_name, email, phone, internet_package, sector, created_at, updated_at)
       VALUES ($id, $fullName, $email, $phone, $internetPackage, $sector, $now, $now)`,
      {
        bind: {
          id,
          fullName,
          email,
          phone,
          internetPackage,
          sector,
          now,
        },
        type: QueryTypes.INSERT,
      },
    );

    return res.status(201).json({
      message: 'Customer added successfully',
      customer: {
        id,
        fullName,
        email,
        phone,
        internetPackage,
        sector,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/customers - Retrieve all customers ordered by newest first
router.get('/', async (_req, res, next) => {
  try {
    const customers = await sequelize.query(
      `SELECT id, full_name AS fullName, email, phone, internet_package AS internetPackage, sector, created_at AS createdAt
       FROM customers
       ORDER BY created_at DESC`,
      { type: QueryTypes.SELECT },
    );

    return res.status(200).json({ customers });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;