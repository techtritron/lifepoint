import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import Patient from '@/models/Patient';
import Branch from '@/models/Branch';
import { generatePatientId } from '@/lib/services/patientIdService';
import mongoose from 'mongoose';

export async function POST(req: NextRequest) {
  try {
    await dbConnect();
    const body = await req.json();

    const {
      patientId,
      dob,
      contact,
      email,
      password,
      firstName,
      lastName,
      gender,
      address,
      city,
      state,
      maritalStatus,
      bloodGroup,
    } = body;

    if (!password || password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 });
    }

    let linkedPatient: any = null;

    if (patientId) {
      // 1. Linking an existing Patient ID
      const queryId = patientId.trim().toUpperCase().replace(/-/g, '/');
      linkedPatient = await Patient.findOne({ patientId: queryId });

      if (!linkedPatient) {
        return NextResponse.json({ error: `Patient ID ${queryId} was not found in the EMR.` }, { status: 404 });
      }

      // Verify credentials match
      const isDobValid = (() => {
        if (!linkedPatient.dateOfBirth) return true;
        if (!dob) return false;
        const date1 = new Date(dob);
        const date2 = new Date(linkedPatient.dateOfBirth);
        const localMatch = date1.getFullYear() === date2.getFullYear() &&
                           date1.getMonth() === date2.getMonth() &&
                           date1.getDate() === date2.getDate();
        const utcMatch = date1.getUTCFullYear() === date2.getUTCFullYear() &&
                         date1.getUTCMonth() === date2.getUTCMonth() &&
                         date1.getUTCDate() === date2.getUTCDate();
        return localMatch || utcMatch;
      })();

      if (!isDobValid) {
        return NextResponse.json({ error: 'Provided Date of Birth does not match EMR files.' }, { status: 400 });
      }

      const cleanProvidedContact = contact ? contact.replace(/\D/g, '') : '';
      const cleanPatientContact = linkedPatient.phoneNumber ? linkedPatient.phoneNumber.replace(/\D/g, '') : '';

      if (cleanProvidedContact && cleanPatientContact && !cleanPatientContact.endsWith(cleanProvidedContact.slice(-4))) {
        return NextResponse.json({ error: 'Provided contact number does not match registered EMR records.' }, { status: 400 });
      }

      // Check if user is already linked
      const existingUser = await User.findOne({ patientId: queryId });
      if (existingUser) {
        return NextResponse.json({ error: 'An online account is already linked to this Patient ID.' }, { status: 400 });
      }
    } else {
      // 2. Registering a new patient
      if (!firstName || !lastName || !contact || !gender) {
        return NextResponse.json({ error: 'New patients require First Name, Last Name, Phone, and Gender.' }, { status: 400 });
      }

      // Find default branch
      const branch = await Branch.findOne() || await Branch.create({
        name: 'Life Point Medical Centre - Main Branch',
        code: 'LPMC-MAIN',
        address: '123 Medical Avenue',
        city: 'Lagos',
        state: 'Lagos',
        country: 'Nigeria',
        phone: '+234-800-LIFEPOINT',
        email: 'info@lifepointmedical.com',
        isActive: true,
      });

      // Find an admin user to assign registeredBy
      const admin = await User.findOne({ role: 'ADMIN' });
      const adminId = admin ? admin._id : new mongoose.Types.ObjectId();

      const newPid = await generatePatientId(branch._id.toString());

      linkedPatient = await Patient.create({
        patientId: newPid,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        gender,
        dateOfBirth: dob ? new Date(dob) : undefined,
        phoneNumber: contact.trim(),
        email: email ? email.trim().toLowerCase() : undefined,
        address: address ? address.trim() : 'Lifepoint VI Residence',
        city: city ? city.trim() : undefined,
        state: state ? state.trim() : undefined,
        maritalStatus: maritalStatus ? maritalStatus.trim() : undefined,
        bloodGroup: bloodGroup ? bloodGroup.trim() : undefined,
        country: 'Nigeria',
        emergencyContact: {
          name: 'Emergency Contact',
          relationship: 'Other',
          phoneNumber: contact.trim()
        },
        registeredBy: adminId,
        branchId: branch._id,
        isActive: true
      });
    }

    const emailRaw = email ? email.trim().toLowerCase() : `${linkedPatient.patientId.toLowerCase()}@lifepoint-patient.com`;

    // Ensure email is unique across users
    const emailExists = await User.findOne({ email: emailRaw });
    if (emailExists) {
      return NextResponse.json({ error: 'Email address is already in use by another account.' }, { status: 400 });
    }

    // Create the User account
    const user = await User.create({
      firstName: linkedPatient.firstName,
      lastName: linkedPatient.lastName,
      email: emailRaw,
      password: password,
      phoneNumber: linkedPatient.phoneNumber || contact || '+2348000000000',
      role: 'PATIENT',
      branchId: linkedPatient.branchId,
      patientId: linkedPatient.patientId,
      isActive: true,
    });

    return NextResponse.json({
      message: 'Account registered successfully.',
      user: {
        id: user._id,
        email: user.email,
        name: user.getFullName(),
        role: user.role,
        patientId: user.patientId,
      },
      patient: linkedPatient,
    }, { status: 201 });

  } catch (error: any) {
    console.error('Registration error:', error);
    return NextResponse.json({ error: 'Internal registration error', details: error.message }, { status: 500 });
  }
}
