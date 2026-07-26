import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import bcrypt from 'bcryptjs';

export async function POST(req: NextRequest) {
  try {
    await dbConnect();
    const body = await req.json();
    const { loginId, password } = body;

    if (!loginId || !password) {
      return NextResponse.json({ error: 'Please input both login identity and password.' }, { status: 400 });
    }

    const queryId = loginId.trim();

    // Look up user by Email, Patient ID, or Phone Number
    const user = await User.findOne({
      $or: [
        { email: queryId.toLowerCase() },
        { patientId: queryId.toUpperCase() },
        { phoneNumber: queryId }
      ]
    }).select('+password');

    if (!user) {
      return NextResponse.json({ error: 'Invalid login identity or password.' }, { status: 401 });
    }

    if (!user.isActive) {
      return NextResponse.json({ error: 'Your account is inactive. Please contact support.' }, { status: 401 });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return NextResponse.json({ error: 'Invalid login identity or password.' }, { status: 401 });
    }

    // Update last login timestamp
    await User.findByIdAndUpdate(user._id, { lastLogin: new Date() });

    // Generate custom session token/JWT representation
    const dummyToken = `lp_session_${user._id}_${Date.now()}`;

    return NextResponse.json({
      message: 'Login successful.',
      token: dummyToken,
      user: {
        id: user._id,
        email: user.email,
        name: user.getFullName(),
        role: user.role,
        patientId: user.patientId,
        phoneNumber: user.phoneNumber,
      }
    });

  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Internal server login error', details: error.message }, { status: 500 });
  }
}
