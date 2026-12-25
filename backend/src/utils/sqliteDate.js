// Same date format Sequelize uses for SQLite, so the models keep reading these columns.
function toSqliteDate(date) {
  return date.toISOString().replace('T', ' ').replace('Z', ' +00:00');
}

module.exports = { toSqliteDate };