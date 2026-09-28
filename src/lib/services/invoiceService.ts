import mongoose from 'mongoose';
import crypto from 'crypto';
import Invoice, { InvoiceStatus, IInvoiceItem } from '@/models/Invoice';
import PatientVisit from '@/models/PatientVisit';
import Prescription from '@/models/Prescription';
import LabTest from '@/models/LabTest';
import Pharmacy from '@/models/Pharmacy';
import Patient from '@/models/Patient';
import ServiceCharge from '@/models/ServiceCharge';

export interface ServicePricing {
  consultation: number;
  labTestBase: number;
  pharmacyMarkup: number;
}

const DEFAULT_PRICING: ServicePricing = {
  consultation: 5000,
  labTestBase: 3000,
  pharmacyMarkup: 1.2
};

/**
 * Fetch service charges from database for a specific branch
 * Falls back to default pricing if no charges are configured
 */
async function getServicePricing(branchId: string): Promise<ServicePricing> {
  try {
    const serviceCharges = await ServiceCharge.find({
      branch: branchId,
      isActive: true
    });

    const pricing: ServicePricing = { ...DEFAULT_PRICING };

    for (const charge of serviceCharges) {
      switch (charge.category) {
        case 'consultation':
          if (charge.serviceName.toLowerCase().includes('consultation')) {
            pricing.consultation = charge.price;
          }
          break;
        case 'laboratory':
          if (charge.serviceName.toLowerCase().includes('base') || 
              charge.serviceName.toLowerCase().includes('standard')) {
            pricing.labTestBase = charge.price;
          }
          break;
        case 'pharmacy':
          if (charge.serviceName.toLowerCase().includes('markup')) {
            pricing.pharmacyMarkup = charge.price;
          }
          break;
      }
    }

    return pricing;
  } catch (error) {
    console.error('Error fetching service pricing, using defaults:', error);
    return DEFAULT_PRICING;
  }
}

/**
 * Get price for a specific service by name and category
 */
async function getServicePrice(branchId: string, category: string, serviceName: string): Promise<number | null> {
  try {
    const serviceCharge = await ServiceCharge.findOne({
      branch: branchId,
      category,
      serviceName: { $regex: new RegExp(serviceName, 'i') },
      isActive: true
    });

    return serviceCharge?.price || null;
  } catch (error) {
    console.error('Error fetching service price:', error);
    return null;
  }
}

export async function generateInvoiceFromVisit(
  visitId: string,
  generatedBy: string,
  pricing: Partial<ServicePricing> = {}
): Promise<any> {
  const visit = await PatientVisit.findById(visitId)
    .populate('patient')
    .populate('branchId');

  if (!visit) {
    throw new Error('Visit not found');
  }

  if (visit.status === 'cancelled') {
    throw new Error('Cannot generate invoice for cancelled visit');
  }

  const patientId = typeof visit.patient === 'object' && visit.patient?._id 
    ? visit.patient._id 
    : visit.patient;
  const patient = await Patient.findById(patientId)
    .populate({
      path: 'insurance.insuranceId',
      model: 'Insurance',
      select: 'name code type coveragePercentage'
    })
    .lean() as any;

  if (!patient) {
    throw new Error('Patient not found');
  }

  const branchId = typeof visit.branchId === 'object' && visit.branchId?._id
    ? visit.branchId._id.toString()
    : (typeof visit.branchId === 'string' ? visit.branchId : visit.branchId?.toString());
  
  if (!branchId) {
    throw new Error('Visit has no branch assigned');
  }
  
  const servicePricing = await getServicePricing(branchId);

  // Clean pricing options to prevent undefined or NaN values from overriding defaults
  const cleanPricing: Partial<ServicePricing> = {};
  if (typeof pricing?.consultation === 'number' && !isNaN(pricing.consultation)) {
    cleanPricing.consultation = pricing.consultation;
  }
  if (typeof pricing?.labTestBase === 'number' && !isNaN(pricing.labTestBase)) {
    cleanPricing.labTestBase = pricing.labTestBase;
  }
  if (typeof pricing?.pharmacyMarkup === 'number' && !isNaN(pricing.pharmacyMarkup)) {
    cleanPricing.pharmacyMarkup = pricing.pharmacyMarkup;
  }

  const finalPricing: ServicePricing = {
    consultation: cleanPricing.consultation ?? servicePricing.consultation ?? DEFAULT_PRICING.consultation,
    labTestBase: cleanPricing.labTestBase ?? servicePricing.labTestBase ?? DEFAULT_PRICING.labTestBase,
    pharmacyMarkup: cleanPricing.pharmacyMarkup ?? servicePricing.pharmacyMarkup ?? DEFAULT_PRICING.pharmacyMarkup,
  };

  const items: IInvoiceItem[] = [];

  if (visit.stages?.doctor?.clockedInAt) {
    const fetchedPrice = await getServicePrice(branchId, 'consultation', 'consultation');
    const consultationPrice = (typeof fetchedPrice === 'number' && !isNaN(fetchedPrice))
      ? fetchedPrice
      : finalPricing.consultation;
    
    const validPrice = Math.max(0, Number(consultationPrice) || 0);

    items.push({
      description: 'Consultation Fee',
      quantity: 1,
      unitPrice: validPrice,
      total: validPrice
    });
  }

  const prescriptions = await Prescription.find({
    visit: visitId,
    status: { $in: ['active', 'dispensed'] },
  });
  for (const prescription of prescriptions) {
    for (const med of prescription.medications) {
      const pharmacyItem = await Pharmacy.findOne({
        branchId,
        isActive: true,
        productName: { $regex: new RegExp(med.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      });
      
      const rawUnitPrice = pharmacyItem?.price ?? 1000;
      const unitPrice = Math.max(0, Number(rawUnitPrice) || 1000);
      const quantity = Math.max(1, Number(med.quantity) || 1);
      const markup = Math.max(1, Number(finalPricing.pharmacyMarkup) || 1.2);
      const total = unitPrice * quantity * markup;

      items.push({
        description: `${med.name} - ${med.dosage || ''} (${med.duration || ''})`.trim(),
        quantity,
        unitPrice: Math.round(unitPrice * markup),
        total: Math.round(total)
      });
    }
  }

  const labTests = await LabTest.find({ visit: visitId }).populate('serviceCharge');
  const seenLabTests = new Set<string>();
  for (const labTest of labTests) {
    const testId = labTest._id.toString();
    const testKey = `${labTest.testName?.trim().toLowerCase()}_${labTest.testCategory?.trim().toLowerCase()}`;
    if (seenLabTests.has(testId) || seenLabTests.has(testKey)) {
      continue;
    }
    seenLabTests.add(testId);
    seenLabTests.add(testKey);

    let labTestPrice = finalPricing.labTestBase;
    
    // First, try to get price from the linked ServiceCharge
    if (labTest.serviceCharge && typeof labTest.serviceCharge === 'object' && 'price' in labTest.serviceCharge && typeof labTest.serviceCharge.price === 'number' && !isNaN(labTest.serviceCharge.price)) {
      labTestPrice = labTest.serviceCharge.price;
    } else {
      // Fallback to searching by name or category
      const fetchedPrice = (await getServicePrice(branchId, 'laboratory', labTest.testName)) || 
                           (await getServicePrice(branchId, 'laboratory', labTest.testCategory));
      if (typeof fetchedPrice === 'number' && !isNaN(fetchedPrice)) {
        labTestPrice = fetchedPrice;
      } else {
        labTestPrice = finalPricing.labTestBase;
      }
    }
    
    const validPrice = Math.max(0, Number(labTestPrice) || 0);

    items.push({
      description: `Lab Test: ${labTest.testName}`,
      quantity: 1,
      unitPrice: validPrice,
      total: validPrice
    });
  }

  const XrayTest = (await import('@/models/XrayTest')).default;
  const xrayTests = await XrayTest.find({ visit: visitId }).populate('serviceCharge');
  const seenXrayTests = new Set<string>();
  for (const xrayTest of xrayTests) {
    const testId = xrayTest._id.toString();
    const testKey = `${xrayTest.testName?.trim().toLowerCase()}_${xrayTest.testCategory?.trim().toLowerCase()}`;
    if (seenXrayTests.has(testId) || seenXrayTests.has(testKey)) {
      continue;
    }
    seenXrayTests.add(testId);
    seenXrayTests.add(testKey);

    let xrayPrice = 15000;
    if (
      xrayTest.serviceCharge &&
      typeof xrayTest.serviceCharge === 'object' &&
      'price' in xrayTest.serviceCharge &&
      typeof (xrayTest.serviceCharge as any).price === 'number' &&
      !isNaN((xrayTest.serviceCharge as any).price)
    ) {
      xrayPrice = (xrayTest.serviceCharge as any).price;
    } else {
      const fetchedPrice =
        (await getServicePrice(branchId, 'imaging', xrayTest.testName)) ||
        (await getServicePrice(branchId, 'radiology', xrayTest.testName)) ||
        (await getServicePrice(branchId, 'xray', xrayTest.testName)) ||
        (await getServicePrice(branchId, 'imaging', 'x-ray')) ||
        (await getServicePrice(branchId, 'imaging', 'xray'));
      if (typeof fetchedPrice === 'number' && !isNaN(fetchedPrice)) {
        xrayPrice = fetchedPrice;
      }
    }

    const validPrice = Math.max(0, Number(xrayPrice) || 15000);

    items.push({
      description: `X-Ray / Imaging: ${xrayTest.testName}`,
      quantity: 1,
      unitPrice: validPrice,
      total: validPrice
    });
  }

  if (items.length === 0) {
    throw new Error('No billable items found for this visit');
  }

  const subtotal = items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
  const tax = Math.round((Number(subtotal) || 0) * 0.075);
  const discount = 0;
  const grandTotal = Math.max(0, (Number(subtotal) || 0) + (Number(tax) || 0) - (Number(discount) || 0));
  const paidAmount = 0;
  const balance = Math.max(0, grandTotal - paidAmount);

  let insuranceClaim: any = undefined;
  if (patient.insurance) {
    let insuranceDoc: any = patient.insurance.insuranceId;
    if (insuranceDoc && typeof insuranceDoc !== 'object') {
      try {
        insuranceDoc = await mongoose.model('Insurance').findById(insuranceDoc).lean();
      } catch (e) {
        console.error('Error fetching insurance doc:', e);
      }
    }

    const providerName = insuranceDoc?.name || (patient.insurance as any)?.provider || '';
    const policyNumber = patient.insurance.policyNumber || (patient.insurance as any)?.claimNumber || '';
    const coveragePercent = typeof insuranceDoc?.coveragePercentage === 'number'
      ? insuranceDoc.coveragePercentage
      : 100;
    const insuranceType = insuranceDoc?.type || 'HMO';

    if (providerName || policyNumber || patient.insurance.insuranceId) {
      const claimAmount = Math.round(grandTotal * (coveragePercent / 100));
      insuranceClaim = {
        provider: providerName || 'HMO / Insurance',
        claimNumber: policyNumber || `CLM-${Date.now()}`,
        claimAmount: claimAmount,
        status: 'PENDING',
        policyNumber: policyNumber,
        insuranceType: insuranceType,
        coveragePercentage: coveragePercent
      };
    }
  }

  const timestamp = Date.now().toString();
  const randomSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const invoiceNumber = `INV-${timestamp}-${randomSuffix}`;

  const invoiceData = {
    invoiceNumber,
    patientId: visit.patient,
    encounterId: visitId,
    branchId: visit.branchId,
    items,
    subtotal,
    tax,
    discount,
    grandTotal,
    status: InvoiceStatus.PENDING,
    paidAmount,
    balance,
    insuranceClaim,
    generatedBy: new mongoose.Types.ObjectId(generatedBy)
  };

  const invoice = await Invoice.findOneAndUpdate(
    { encounterId: visitId },
    { $setOnInsert: invoiceData },
    { 
      upsert: true, 
      new: true,
      setDefaultsOnInsert: true
    }
  );

  const populatedInvoice = await Invoice.findById(invoice._id)
    .populate({
      path: 'patientId',
      select: 'patientId firstName lastName phoneNumber email insurance',
      populate: {
        path: 'insurance.insuranceId',
        model: 'Insurance',
        select: 'name code type coveragePercentage'
      }
    })
    .populate('branchId', 'name address city state')
    .populate('generatedBy', 'firstName lastName email');

  return populatedInvoice;
}

export async function checkExistingInvoice(visitId: string): Promise<any | null> {
  const invoice = await Invoice.findOne({ encounterId: visitId })
    .populate({
      path: 'patientId',
      select: 'patientId firstName lastName phoneNumber email insurance',
      populate: {
        path: 'insurance.insuranceId',
        model: 'Insurance',
        select: 'name code type coveragePercentage'
      }
    })
    .populate('branchId', 'name address city state')
    .populate('generatedBy', 'firstName lastName email');
  
  if (invoice) {
    let needsSave = false;
    if (isNaN(invoice.subtotal) || invoice.subtotal == null) {
      invoice.subtotal = (invoice.items || []).reduce((sum: number, item: any) => sum + (Number(item.total) || 0), 0);
      needsSave = true;
    }
    if (isNaN(invoice.tax) || invoice.tax == null) {
      invoice.tax = Math.round((Number(invoice.subtotal) || 0) * 0.075);
      needsSave = true;
    }
    if (isNaN(invoice.grandTotal) || invoice.grandTotal == null) {
      invoice.grandTotal = Math.max(0, (Number(invoice.subtotal) || 0) + (Number(invoice.tax) || 0) - (Number(invoice.discount) || 0));
      needsSave = true;
    }
    if (isNaN(invoice.paidAmount) || invoice.paidAmount == null) {
      invoice.paidAmount = 0;
      needsSave = true;
    }
    if (isNaN(invoice.balance) || invoice.balance == null) {
      invoice.balance = Math.max(0, (Number(invoice.grandTotal) || 0) - (Number(invoice.paidAmount) || 0));
      needsSave = true;
    }

    const patientObj = invoice.patientId as any;
    if (!invoice.insuranceClaim && patientObj?.insurance) {
      let insDoc: any = patientObj.insurance?.insuranceId;
      if (insDoc && typeof insDoc !== 'object') {
        try {
          insDoc = await mongoose.model('Insurance').findById(insDoc).lean();
        } catch {}
      }
      const pName = insDoc?.name || patientObj.insurance?.provider;
      const polNum = patientObj.insurance?.policyNumber || patientObj.insurance?.claimNumber;
      if (pName || polNum || patientObj.insurance?.insuranceId) {
        const cPercent = typeof insDoc?.coveragePercentage === 'number' ? insDoc.coveragePercentage : 100;
        invoice.insuranceClaim = {
          provider: pName || 'HMO / Insurance',
          claimNumber: polNum || `CLM-${Date.now()}`,
          claimAmount: Math.round((invoice.grandTotal || 0) * (cPercent / 100)),
          status: 'PENDING',
          policyNumber: polNum || '',
          insuranceType: insDoc?.type || 'HMO',
          coveragePercentage: cPercent
        };
        needsSave = true;
      }
    }

    if (needsSave) {
      await Invoice.findByIdAndUpdate(invoice._id, {
        subtotal: invoice.subtotal,
        tax: invoice.tax,
        grandTotal: invoice.grandTotal,
        paidAmount: invoice.paidAmount,
        balance: invoice.balance,
        ...(invoice.insuranceClaim ? { insuranceClaim: invoice.insuranceClaim } : {})
      });
    }
  }

  return invoice;
}

export async function updateInvoicePayment(
  invoiceId: string,
  paymentAmount: number,
  paymentMethod: string
): Promise<any> {
  const invoice = await Invoice.findById(invoiceId);
  
  if (!invoice) {
    throw new Error('Invoice not found');
  }

  if (invoice.status === InvoiceStatus.CANCELLED) {
    throw new Error('Cannot update payment for cancelled invoice');
  }

  const newPaidAmount = invoice.paidAmount + paymentAmount;
  const newBalance = invoice.grandTotal - newPaidAmount;

  let newStatus = invoice.status;
  if (newBalance === 0) {
    newStatus = InvoiceStatus.PAID;
  } else if (newPaidAmount > 0 && newBalance > 0) {
    newStatus = InvoiceStatus.PARTIALLY_PAID;
  }

  invoice.paidAmount = newPaidAmount;
  invoice.balance = newBalance;
  invoice.status = newStatus;
  invoice.paymentMethod = paymentMethod;

  await invoice.save();

  const updatedInvoice = await Invoice.findById(invoiceId)
    .populate('patientId', 'patientId firstName lastName phoneNumber email insurance')
    .populate('branchId', 'name address city state')
    .populate('generatedBy', 'firstName lastName email');

  return updatedInvoice;
}
