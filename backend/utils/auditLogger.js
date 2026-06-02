const AuditLog = require("../models/AuditLog");

/**
 * Log an audit event to the database.
 * @param {Object} params
 * @param {string} params.eventType
 * @param {string} [params.userId]
 * @param {string} [params.transactionId]
 * @param {Object} [params.metadata]
 * @param {Object} [params.previousValues]
 * @param {Object} [params.updatedValues]
 */
async function logAuditEvent({
  eventType,
  userId,
  transactionId,
  metadata = {},
  previousValues = null,
  updatedValues = null,
}) {
  try {
    const log = new AuditLog({
      eventType,
      userId,
      transactionId,
      metadata,
      previousValues,
      updatedValues,
      timestamp: new Date(),
    });
    await log.save();
    console.log(`[AUDIT LOG] Event '${eventType}' stored. Transaction: ${transactionId || "N/A"}, User: ${userId || "N/A"}`);
  } catch (error) {
    console.error("[AUDIT LOG ERROR] Failed to store audit log:", error);
  }
}

module.exports = { logAuditEvent };
