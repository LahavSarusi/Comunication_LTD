const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// One active recovery flow per user. Only digests are stored, never usable tokens.
module.exports = sequelize.define('PasswordReset', {
  userId: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
  codeHash: { type: DataTypes.STRING(64), allowNull: true },
  // Binds recovery to the password version at issuance. Changing the password
  // through the teammate's section 2 automatically invalidates old recovery flows.
  credentialHash: { type: DataTypes.STRING(64), allowNull: false },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  grantHash: { type: DataTypes.STRING(64), allowNull: true },
  grantExpiresAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'password_resets', underscored: true });
