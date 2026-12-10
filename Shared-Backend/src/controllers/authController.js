import { authService } from "../services/authService.js";
import crypto from "crypto";
import User from "../models/User.js";
import { sendPasswordResetEmail } from "../utils/mailer.js";

/**
 * Handle User Registration
 * POST /api/auth/register
 */
export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const result = await authService.register({ name, email, password });

    res.status(201).json({
      success: true,
      message: "User account created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handle User Login
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const { email, password, adminOnly } = req.body;
    const result = await authService.login({
      email,
      password,
      adminOnly: Boolean(adminOnly),
    });

    res.status(200).json({
      success: true,
      message: "Authentication successful.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handle Real Social / OAuth Sign-In (Google / Facebook)
 * POST /api/auth/social
 */
export async function socialLogin(req, res, next) {
  try {
    const { provider, idToken, accessToken, token } = req.body;
    const result = await authService.authenticateOAuthUser({
      provider: provider || req.params?.provider || "google",
      idToken,
      accessToken,
      token,
    });

    res.status(200).json({
      success: true,
      message: `${provider || "OAuth"} authentication successful.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handle Real Google OAuth Sign-In
 * POST /api/auth/google
 */
export async function googleLogin(req, res, next) {
  try {
    const { idToken, accessToken, token } = req.body;
    const result = await authService.authenticateOAuthUser({
      provider: "google",
      idToken,
      accessToken,
      token,
    });

    res.status(200).json({
      success: true,
      message: "Google authentication successful.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handle Real Facebook OAuth Sign-In
 * POST /api/auth/facebook
 */
export async function facebookLogin(req, res, next) {
  try {
    const { accessToken, token } = req.body;
    const result = await authService.authenticateOAuthUser({
      provider: "facebook",
      accessToken,
      token,
    });

    res.status(200).json({
      success: true,
      message: "Facebook authentication successful.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handle User Logout
 * POST /api/auth/logout
 */
export function logout(req, res) {
  // In JWT stateless architecture, logout is handled on client by discarding token.
  // This endpoint acknowledges the logout request cleanly for client consistency.
  res.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
}

/**
 * Get Current Authenticated User
 * GET /api/auth/me
 */
export async function getMe(req, res, next) {
  try {
    res.status(200).json({
      success: true,
      data: {
        user: req.user.toJSON(),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Request Password Reset Email
 * POST /api/auth/forgot-password
 */
export async function forgotPassword(req, res, next) {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@([^\s@.,]+\.)+[^\s@.,]{2,}$/u.test(email)) {
      return res.status(400).json({
        success: false,
        error: "Please provide a valid email address.",
      });
    }

    const user = await User.findOne({ email }).select(
      "+resetPasswordToken +resetPasswordExpires"
    );

    if (!user) {
      return res.status(200).json({
        success: true,
        message:
          "If an account matches this email address, password reset instructions have been sent.",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const originHeader = req.get("origin");
    const frontendBase =
      (process.env.FRONTEND_URL || process.env.APP_URL || originHeader || "http://localhost:5173")
        .trim()
        .replace(/\/+$/, "");
    const resetUrl = `${frontendBase}/reset-password?token=${rawToken}`;

    const mailResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
    });

    if (!mailResult.configured) {
      return res.status(503).json({
        success: false,
        error:
          "Email delivery is not configured on the server yet (missing SMTP_USER / SMTP_PASS).",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "If an account matches this email address, password reset instructions have been sent. Please check your inbox.",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Complete Password Reset using Token
 * POST /api/auth/reset-password
 */
export async function resetPassword(req, res, next) {
  try {
    const token = String(req.body?.token || "").trim();
    const password = String(req.body?.password || "");

    if (!token) {
      return res.status(400).json({
        success: false,
        error: "Reset token is required.",
      });
    }

    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      return res.status(400).json({
        success: false,
        error:
          "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
      });
    }

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    }).select("+password +resetPasswordToken +resetPasswordExpires");

    if (!user) {
      return res.status(400).json({
        success: false,
        error: "This password reset link is invalid or has expired.",
      });
    }

    user.password = password;
    user.authProvider = "local";
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password reset successful. You can now sign in with your new password.",
    });
  } catch (error) {
    next(error);
  }
}
