import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Message from '@/models/Message';
import Notification from '@/models/Notification';
import User from '@/models/User';
import { requireAuth } from '@/lib/middleware/auth';
import mongoose from 'mongoose';

export async function POST(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const body = await req.json();

      const rawAttachments = Array.isArray(body.attachments)
        ? body.attachments.filter(
            (u: unknown) => typeof u === 'string' && u.length > 0 && /^https?:\/\//i.test(u as string)
          )
        : [];
      const attachments = rawAttachments.slice(0, 12);

      if (!body.recipient || !body.subject) {
        return NextResponse.json(
          { error: 'Missing required fields: recipient, subject' },
          { status: 400 }
        );
      }

      let messageText = typeof body.message === 'string' ? body.message.trim() : '';
      if (!messageText && attachments.length === 0) {
        return NextResponse.json(
          { error: 'Message text or at least one attachment is required' },
          { status: 400 }
        );
      }
      if (!messageText && attachments.length > 0) {
        const first = attachments[0] as string;
        const isVoice = /\/(video|raw)\/|\.(webm|ogg|mp3|m4a|wav)(\?|$)/i.test(first);
        messageText = isVoice ? '🎤 Voice message' : '📎 Attachment';
      }

      const recipient = await User.findById(body.recipient);
      if (!recipient) {
        return NextResponse.json(
          { error: 'Recipient not found' },
          { status: 404 }
        );
      }

      const sender = (await User.findById(session.user.id).select('branchId').lean()) as {
        branchId?: unknown;
      } | null;
      const branchRaw = sender?.branchId;
      const branchId =
        branchRaw && typeof branchRaw === 'object' && '_id' in branchRaw
          ? (branchRaw as { _id: mongoose.Types.ObjectId })._id
          : branchRaw;

      if (!branchId || !mongoose.Types.ObjectId.isValid(String(branchId))) {
        return NextResponse.json(
          { error: 'Your account has no branch assigned; cannot send messages.' },
          { status: 400 }
        );
      }

      const priorityRaw = typeof body.priority === 'string' ? body.priority : 'normal';
      const priority = (['low', 'normal', 'high', 'urgent'] as const).includes(
        priorityRaw as 'low' | 'normal' | 'high' | 'urgent'
      )
        ? (priorityRaw as 'low' | 'normal' | 'high' | 'urgent')
        : 'normal';

      const messageData: Record<string, unknown> = {
        sender: session.user.id,
        recipient: body.recipient,
        branchId,
        subject: String(body.subject).trim(),
        message: messageText,
        priority,
        attachments,
      };

      if (body.relatedPatient && mongoose.Types.ObjectId.isValid(String(body.relatedPatient))) {
        messageData.relatedPatient = body.relatedPatient;
      }
      if (body.relatedVisit && mongoose.Types.ObjectId.isValid(String(body.relatedVisit))) {
        messageData.relatedVisit = body.relatedVisit;
      }

      const newMessage = await Message.create(messageData);

      const populatedMessage = await Message.findById(newMessage._id)
        .populate('sender', 'firstName lastName email role')
        .populate('recipient', 'firstName lastName email role')
        .populate('relatedPatient', 'patientId firstName lastName')
        .populate('relatedVisit');

      const fromName = [session.user.firstName, session.user.lastName].filter(Boolean).join(' ').trim() || 'Staff';

      await Notification.create({
        recipient: body.recipient,
        sender: session.user.id,
        branchId,
        title: `New message from ${fromName}`,
        message: String(body.subject).trim(),
        type: 'message',
        relatedModel: 'Message',
        relatedId: newMessage._id,
        actionUrl: `/messages/${newMessage._id}`,
        isRead: false,
      });

      return NextResponse.json(
        {
          message: 'Message sent successfully',
          data: populatedMessage
        },
        { status: 201 }
      );

    } catch (error: any) {
      console.error('Send message error:', error);

      if (error.name === 'ValidationError') {
        const validationErrors = Object.keys(error.errors).map(
          key => error.errors[key].message
        );
        return NextResponse.json(
          { error: 'Validation error', details: validationErrors },
          { status: 400 }
        );
      }

      return NextResponse.json(
        { error: 'Failed to send message', message: error.message },
        { status: 500 }
      );
    }
  });
}

export async function GET(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const { searchParams } = new URL(req.url);
      const page = parseInt(searchParams.get('page') || '1');
      const limit = parseInt(searchParams.get('limit') || '20');

      const userId = new mongoose.Types.ObjectId(session.user.id);

      const conversations = await Message.aggregate([
        {
          $match: {
            $or: [
              { sender: userId },
              { recipient: userId }
            ]
          }
        },
        {
          $sort: { createdAt: -1 }
        },
        {
          $addFields: {
            conversationWith: {
              $cond: {
                if: { $eq: ['$sender', userId] },
                then: '$recipient',
                else: '$sender'
              }
            }
          }
        },
        {
          $group: {
            _id: '$conversationWith',
            lastMessage: { $first: '$$ROOT' },
            unreadCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$recipient', userId] },
                      { $eq: ['$isRead', false] }
                    ]
                  },
                  1,
                  0
                ]
              }
            }
          }
        },
        {
          $sort: { 'lastMessage.createdAt': -1 }
        },
        {
          $skip: (page - 1) * limit
        },
        {
          $limit: limit
        }
      ]);

      await User.populate(conversations, {
        path: '_id',
        select: 'firstName lastName email role'
      });

      await User.populate(conversations, {
        path: 'lastMessage.sender',
        select: 'firstName lastName email role'
      });

      await User.populate(conversations, {
        path: 'lastMessage.recipient',
        select: 'firstName lastName email role'
      });

      const totalConversations = await Message.aggregate([
        {
          $match: {
            $or: [
              { sender: userId },
              { recipient: userId }
            ]
          }
        },
        {
          $addFields: {
            conversationWith: {
              $cond: {
                if: { $eq: ['$sender', userId] },
                then: '$recipient',
                else: '$sender'
              }
            }
          }
        },
        {
          $group: {
            _id: '$conversationWith'
          }
        },
        {
          $count: 'total'
        }
      ]);

      const totalCount = totalConversations[0]?.total || 0;
      const totalPages = Math.ceil(totalCount / limit);

      return NextResponse.json({
        conversations,
        pagination: {
          currentPage: page,
          totalPages,
          totalCount,
          limit,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1
        }
      });

    } catch (error: any) {
      console.error('Get conversations error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch conversations', message: error.message },
        { status: 500 }
      );
    }
  });
}
