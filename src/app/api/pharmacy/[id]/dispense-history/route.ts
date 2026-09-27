import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Pharmacy from '@/models/Pharmacy';
import PharmacyDispenseLog from '@/models/PharmacyDispenseLog';
import Prescription from '@/models/Prescription';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource, extractPaginationParams, buildPaginationResponse } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.PHARMACY, UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN, UserRole.BILLING])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid product ID' },
            { status: 400 }
          );
        }

        const product = await Pharmacy.findById(id).populate('branchId', 'name code');
        if (!product) {
          return NextResponse.json(
            { error: 'Pharmacy product not found' },
            { status: 404 }
          );
        }

        const productBranchId = product.branchId?._id?.toString() || product.branchId?.toString();
        if (!canAccessResource(session.user, productBranchId)) {
          return NextResponse.json(
            { error: 'You do not have access to view this product dispense history' },
            { status: 403 }
          );
        }

        const { searchParams } = new URL(req.url);
        const { page, limit } = extractPaginationParams(searchParams);
        const skip = (page - 1) * limit;

        const search = searchParams.get('search') || '';
        const dispenseType = searchParams.get('dispenseType');
        const startDate = searchParams.get('startDate');
        const endDate = searchParams.get('endDate');

        // Build dispense logs query
        const logQuery: any = {
          $or: [
            { pharmacyId: product._id },
            { productId: product.productId },
          ],
        };

        if (dispenseType && dispenseType !== 'all') {
          logQuery.dispenseType = dispenseType;
        }

        if (startDate || endDate) {
          logQuery.dispensedAt = {};
          if (startDate) {
            logQuery.dispensedAt.$gte = new Date(startDate);
          }
          if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            logQuery.dispensedAt.$lte = end;
          }
        }

        if (search) {
          const searchRegex = new RegExp(search.trim(), 'i');
          logQuery.$and = [
            {
              $or: [
                { patientName: searchRegex },
                { patientCode: searchRegex },
                { prescriptionNumber: searchRegex },
                { dispensedByName: searchRegex },
                { prescribedByName: searchRegex },
                { notes: searchRegex },
                { batchNumber: searchRegex },
              ],
            },
          ];
        }

        const totalLogs = await PharmacyDispenseLog.countDocuments(logQuery);

        let logs = await PharmacyDispenseLog.find(logQuery)
          .populate('patientId', 'firstName lastName patientId phoneNumber email gender')
          .populate('dispensedBy', 'firstName lastName email role')
          .populate('prescribedBy', 'firstName lastName email role')
          .populate('visitId', 'visitNumber status')
          .populate('prescriptionId', 'prescriptionNumber diagnosis')
          .sort({ dispensedAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean();

        // If no dedicated logs exist yet, look up historical dispensed prescriptions for this drug
        let historicalLogs: any[] = [];
        if (totalLogs === 0 && (!dispenseType || dispenseType === 'all' || dispenseType === 'prescription')) {
          const drugNameRegex = new RegExp(`^${product.productName.trim()}$`, 'i');
          const genericRegex = product.genericName
            ? new RegExp(`^${product.genericName.trim()}$`, 'i')
            : null;

          const rxOrFilter: any[] = [{ 'medications.name': drugNameRegex }];
          if (genericRegex) {
            rxOrFilter.push({ 'medications.name': genericRegex });
          }

          const rxQuery: any = {
            status: 'dispensed',
            $or: rxOrFilter,
          };

          if (productBranchId) {
            rxQuery.branchId = new mongoose.Types.ObjectId(productBranchId);
          }

          const historicalPrescriptions = await Prescription.find(rxQuery)
            .populate('patient', 'firstName lastName patientId phoneNumber email gender')
            .populate('doctor', 'firstName lastName email role')
            .populate('dispensedBy', 'firstName lastName email role')
            .sort({ dispensedAt: -1, updatedAt: -1 })
            .limit(50)
            .lean();

          historicalLogs = historicalPrescriptions.flatMap((rx: any) => {
            const matchingMeds = (rx.medications || []).filter(
              (m: any) =>
                m.name?.toLowerCase().includes(product.productName.toLowerCase()) ||
                (product.genericName && m.name?.toLowerCase().includes(product.genericName.toLowerCase()))
            );

            return matchingMeds.map((med: any, idx: number) => {
              const patientObj = rx.patient || {};
              const doctorObj = rx.doctor || {};
              const dispenserObj = rx.dispensedBy || rx.doctor || {};
              const dispensedDate = rx.dispensedAt || rx.updatedAt || rx.createdAt;

              return {
                _id: `hist-${rx._id}-${idx}`,
                pharmacyId: product._id,
                productId: product.productId,
                productName: product.productName,
                genericName: product.genericName,
                branchId: product.branchId,
                patientId: patientObj,
                patientName: `${patientObj.firstName || ''} ${patientObj.lastName || ''}`.trim() || 'Outpatient',
                patientCode: patientObj.patientId || 'N/A',
                visitId: rx.visit,
                prescriptionId: rx,
                prescriptionNumber: rx.prescriptionNumber || 'N/A',
                quantity: med.quantity || 1,
                unit: product.unit || 'unit',
                dosage: med.dosage || '-',
                frequency: med.frequency || '-',
                duration: med.duration || '-',
                instructions: med.instructions || '',
                unitPrice: product.price || 0,
                totalPrice: (product.price || 0) * (med.quantity || 1),
                dispenseType: 'prescription',
                dispensedBy: dispenserObj,
                dispensedByName: `${dispenserObj.firstName || ''} ${dispenserObj.lastName || ''}`.trim() || 'Pharmacist',
                dispensedByRole: dispenserObj.role || 'pharmacy',
                prescribedBy: doctorObj,
                prescribedByName: `${doctorObj.firstName || ''} ${doctorObj.lastName || ''}`.trim() || 'Doctor',
                notes: rx.notes || 'Prescription Dispense',
                dispensedAt: dispensedDate,
                createdAt: rx.createdAt,
              };
            });
          });
        }

        const effectiveLogs = totalLogs > 0 ? logs : historicalLogs;
        const totalCount = totalLogs > 0 ? totalLogs : historicalLogs.length;

        // Compute summary metrics
        let totalQuantity = 0;
        let uniquePatientsSet = new Set<string>();
        let lastDispensedAt: Date | null = null;

        if (totalLogs > 0) {
          const statsAggregate = await PharmacyDispenseLog.aggregate([
            {
              $match: {
                $or: [
                  { pharmacyId: product._id },
                  { productId: product.productId },
                ],
              },
            },
            {
              $group: {
                _id: null,
                totalQuantity: { $sum: '$quantity' },
                totalEvents: { $sum: 1 },
                lastDispensedAt: { $max: '$dispensedAt' },
                uniquePatients: { $addToSet: '$patientId' },
              },
            },
          ]);

          if (statsAggregate.length > 0) {
            totalQuantity = statsAggregate[0].totalQuantity || 0;
            lastDispensedAt = statsAggregate[0].lastDispensedAt || null;
            const uniquePatients = (statsAggregate[0].uniquePatients || []).filter(Boolean);
            uniquePatientsSet = new Set(uniquePatients.map((p: any) => p.toString()));
          }
        } else {
          historicalLogs.forEach((log) => {
            totalQuantity += log.quantity || 0;
            if (log.patientId?._id) {
              uniquePatientsSet.add(log.patientId._id.toString());
            }
            if (!lastDispensedAt || new Date(log.dispensedAt) > new Date(lastDispensedAt)) {
              lastDispensedAt = log.dispensedAt;
            }
          });
        }

        const summary = {
          product: {
            _id: product._id,
            productId: product.productId,
            productName: product.productName,
            genericName: product.genericName,
            category: product.category,
            manufacturer: product.manufacturer,
            price: product.price,
            stock: product.stock,
            unit: product.unit,
            minStockLevel: product.minStockLevel || 10,
            batchNumber: product.batchNumber,
            expiryDate: product.expiryDate,
            branch: product.branchId,
          },
          stats: {
            totalQuantity,
            totalEvents: totalCount,
            lastDispensedAt: lastDispensedAt ? new Date(lastDispensedAt).toISOString() : null,
            currentStock: product.stock,
            uniquePatientsCount: uniquePatientsSet.size,
          },
        };

        const paginationInfo = buildPaginationResponse(page, limit, totalCount);

        return NextResponse.json({
          summary,
          logs: effectiveLogs,
          pagination: paginationInfo,
        });
      } catch (error: any) {
        console.error('Get dispense history error:', error);
        return NextResponse.json(
          { error: 'Failed to fetch dispense history', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
