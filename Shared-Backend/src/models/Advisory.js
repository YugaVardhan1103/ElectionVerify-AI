import mongoose from "mongoose";

const AdvisorySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Advisory title is required"],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters"],
    },
    message: {
      type: String,
      required: [true, "Advisory message is required"],
      trim: true,
      maxlength: [2000, "Message cannot exceed 2000 characters"],
    },
    severity: {
      type: String,
      enum: ["info", "warning", "urgent"],
      default: "info",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    createdByName: {
      type: String,
      default: "Platform Administrator",
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(doc, ret) {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const Advisory = mongoose.model("Advisory", AdvisorySchema);
export default Advisory;
