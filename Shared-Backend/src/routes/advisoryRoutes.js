import { Router } from "express";
import mongoose from "mongoose";
import { Advisory } from "../models/Advisory.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { USER_ROLES } from "../config/constants.js";

const router = Router();

// List latest advisories / broadcast notifications for all users
router.get("/", async (req, res, next) => {
  try {
    const advisories = await Advisory.find()
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const formatted = advisories.map((a) => ({
      ...a,
      id: a._id ? a._id.toString() : a.id,
    }));

    res.status(200).json({
      success: true,
      data: { advisories: formatted },
    });
  } catch (error) {
    next(error);
  }
});

// Create & broadcast a new advisory to all users (Admin only)
router.post("/", requireAuth, requireRole(USER_ROLES.ADMIN), async (req, res, next) => {
  try {
    const { title, message, severity = "info" } = req.body || {};
    if (!title || typeof title !== "string" || title.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: "Advisory title must be at least 2 characters.",
      });
    }
    if (!message || typeof message !== "string" || message.trim().length < 5) {
      return res.status(400).json({
        success: false,
        error: "Advisory message must be at least 5 characters.",
      });
    }

    const validSeverity = ["info", "warning", "urgent"].includes(severity)
      ? severity
      : "info";

    const advisory = await Advisory.create({
      title: title.trim(),
      message: message.trim(),
      severity: validSeverity,
      createdBy: req.user._id,
      createdByName: req.user.name || "Platform Administrator",
    });

    res.status(201).json({
      success: true,
      message: "Advisory sent to all users.",
      data: { advisory: advisory.toJSON() },
    });
  } catch (error) {
    next(error);
  }
});

// Delete an advisory (Admin only)
router.delete("/:id", requireAuth, requireRole(USER_ROLES.ADMIN), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid advisory identifier.",
      });
    }

    const deleted = await Advisory.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: "Advisory not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Advisory deleted.",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
