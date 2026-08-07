"use client";
import React, { useState, useEffect, useRef } from 'react';
import { Modal } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { useReactToPrint } from 'react-to-print';
import { apiClient } from '@/lib/services/api-client';
import { PatientVisit } from '@/types/emr';
import PaymentReceipt from '@/components/manage/billing/PaymentReceipt';

interface PrintReceiptModalProps {
  visit: PatientVisit | null;
  patientInfo?: {
    name: string;
    patientId: string;
  };
  show: boolean;
  onHide: () => void;
}

export default function PrintReceiptModal({
  visit,
  patientInfo,
  show,
  onHide,
}: PrintReceiptModalProps) {
  const [loading, setLoading] = useState(false);
  const [invoice, setInvoice] = useState<any>(null);
  const [payment, setPayment] = useState<any>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: receiptRef,
    documentTitle: `Receipt_${invoice?.invoiceNumber || 'Bill'}`,
  });

  useEffect(() => {
    if (show && visit?._id) {
      fetchInvoiceAndPayments();
    } else {
      setInvoice(null);
      setPayment(null);
    }
  }, [show, visit?._id]);

  const fetchInvoiceAndPayments = async () => {
    if (!visit?._id) return;
    setLoading(true);
    try {
      // 1. Fetch Invoice
      let invoiceData = null;
      
      // Try GET first
      try {
        const invoiceResponse = await apiClient.get<{ invoice: any }>(
          `/api/billing/generate-from-visit?visitId=${visit._id}`,
          { showErrorToast: false }
        );
        invoiceData = invoiceResponse.invoice;
      } catch (getErr: any) {
        console.warn('Failed to check existing invoice for print:', getErr?.message);
      }
      
      // If no invoice found, try to generate one
      if (!invoiceData) {
        try {
          const genResponse = await apiClient.post<{ invoice: any }>(
            '/api/billing/generate-from-visit',
            { visitId: visit._id },
            { showErrorToast: false, showSuccessToast: false }
          );
          invoiceData = genResponse.invoice;
        } catch (genErr: any) {
          console.warn('Failed to generate invoice for print:', genErr?.message);
        }
      }

      if (!invoiceData) {
        toast.error('No invoice found for this visit. The visit may not have billable items.');
        setLoading(false);
        return;
      }
      setInvoice(invoiceData);

      // 2. Fetch Payments
      try {
        const paymentsResponse = await apiClient.get<{ payments: any[] }>(
          `/api/billing/payments?invoice=${invoiceData._id}`,
          { showErrorToast: false }
        );

        if (paymentsResponse.payments && paymentsResponse.payments.length > 0) {
          // Use the most recent payment
          setPayment(paymentsResponse.payments[0]);
        } else {
          setPayment(null);
        }
      } catch (err) {
        console.error('Failed to fetch payments for invoice:', err);
        setPayment(null);
      }
    } catch (error: any) {
      console.error('Failed to load billing information:', error);
      toast.error('Failed to load billing records. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getPatientProp = () => {
    if (!invoice) return null;
    const patientObj = typeof invoice.patientId === 'object' && invoice.patientId ? invoice.patientId : (visit?.patient || {});
    return {
      patientId: patientObj.patientId || patientInfo?.patientId || 'N/A',
      firstName: patientObj.firstName || patientInfo?.name?.split(' ')[0] || '',
      lastName: patientObj.lastName || patientInfo?.name?.split(' ').slice(1).join(' ') || '',
      insurance: patientObj.insurance,
    };
  };

  const getVisitProp = () => {
    if (!visit) return null;
    return {
      visitNumber: visit.visitNumber,
      visitDate: visit.visitDate,
      diagnosis: visit.stages?.doctor?.diagnosis || '',
    };
  };

  const getInvoiceProp = () => {
    if (!invoice) return null;
    return {
      invoiceNumber: invoice.invoiceNumber,
      items: invoice.items || [],
      subtotal: invoice.subtotal || 0,
      tax: invoice.tax || 0,
      discount: invoice.discount || 0,
      grandTotal: invoice.grandTotal || 0,
      paidAmount: invoice.paidAmount || 0,
      balance: invoice.balance || 0,
      insuranceClaim: invoice.insuranceClaim,
    };
  };

  const getPaymentProp = () => {
    if (payment) {
      return {
        paymentNumber: payment.paymentNumber,
        amount: payment.amount,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        paymentDate: payment.paymentDate,
        receivedBy: payment.receivedBy,
      };
    }
    
    // Default fallback if no payments have been processed yet
    return {
      paymentNumber: 'PENDING',
      amount: 0,
      paymentMethod: invoice?.paymentMethod || 'N/A',
      paymentDate: invoice?.createdAt || new Date(),
      receivedBy: invoice?.generatedBy ? {
        firstName: invoice.generatedBy.firstName || '',
        lastName: invoice.generatedBy.lastName || '',
      } : undefined,
    };
  };

  const patientProp = getPatientProp();
  const visitProp = getVisitProp();
  const invoiceProp = getInvoiceProp();
  const paymentProp = getPaymentProp();

  return (
    <Modal show={show} onHide={onHide} centered size="lg">
      <Modal.Header closeButton>
        <Modal.Title>Print Bill / Payment Receipt</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading details...</span>
            </div>
            <p className="mt-2 text-muted">Retrieving billing information...</p>
          </div>
        ) : invoiceProp && patientProp && visitProp ? (
          <>
            {/* Offscreen printable component */}
            <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', width: '800px' }}>
              <PaymentReceipt
                ref={receiptRef}
                payment={paymentProp}
                patient={patientProp}
                visit={visitProp}
                invoice={invoiceProp}
              />
            </div>

            {/* Scrollable preview component */}
            <div 
              className="receipt-preview border rounded p-3 bg-light" 
              style={{ maxHeight: '500px', overflowY: 'auto' }}
            >
              <PaymentReceipt
                payment={paymentProp}
                patient={patientProp}
                visit={visitProp}
                invoice={invoiceProp}
              />
            </div>
          </>
        ) : (
          <div className="text-center py-4 text-danger">
            <i className="ti ti-alert-triangle fs-2"></i>
            <p className="mt-2 mb-3">Failed to load billing records. Please try again.</p>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm"
              onClick={fetchInvoiceAndPayments}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner-border spinner-border-sm me-1"></span>
                  Retrying...
                </>
              ) : (
                <>
                  <i className="ti ti-refresh me-1"></i>
                  Retry
                </>
              )}
            </button>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer className="gap-2">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onHide}
        >
          Close
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handlePrint}
          disabled={loading || !invoice}
        >
          <i className="ti ti-printer me-2"></i>
          Print Receipt / Bill
        </button>
      </Modal.Footer>
    </Modal>
  );
}
