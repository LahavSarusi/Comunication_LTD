const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Customer = sequelize.define(
  'Customer',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    fullName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: { len: [2, 100] },
    },
    email: {
      type: DataTypes.STRING(254),
      allowNull: false,
      validate: { isEmail: true },
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: { len: [7, 20] },
    },
    internetPackage: {
      type: DataTypes.STRING(60),
      allowNull: false,
    },
    sector: {
      type: DataTypes.STRING(60),
      allowNull: false,
    },
  },
  {
    tableName: 'customers',
    underscored: true,
  },
);

module.exports = Customer;