"use client";
import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Table, Button, Input, Select, Tag, DatePicker, Space, Spin, Modal, Descriptions, Divider } from "antd";
import { 
  SearchOutlined,
  DownloadOutlined,
  EyeOutlined,
  SafetyOutlined,
  PrinterOutlined,
  MedicineBoxOutlined,
  ExperimentOutlined,
  FileTextOutlined
} from "@ant-design/icons";
import { UserRole } from "@/types/emr";
import { all_routes } from "@/router/all_routes";
import { apiClient } from "@/lib/services/api-client";
import CommonFooter from "@/core/common-components/common-footer/commonFooter";
import dayjs from "dayjs";
import { useReactToPrint } from "react-to-print";

const { RangePicker } = DatePicker;

interface Insurance {
  _id: string;
  name: string;
  code: string;
  type: string;
  coveragePercentage: number;
}

interface PatientVisitData {
  _id: string;
  rowType?: 'visit' | 'patient';
  patient: {
    _id: string;
    patientId: string;
    firstName: string;
    lastName: string;
    phoneNumber: string;
  };
  visitNumber: string;
  visitDate: Date;
  visitType: string;
  currentStage: string;
  status: string;
  services: {
    consultations: any[];
    labTests: any[];
    prescriptions: any[];
    procedures: any[];
  };
  totalExpenses: number;
  insurance: {
    provider: string;
    policyNumber: string;
  };
}

interface VisitDetail {
  visit: {
    _id: string;
    visitNumber: string;
    visitDate: string;
    visitType: string;
    currentStage: string;
    status: string;
  };
  patient: {
    _id: string;
    patientId: string;
    firstName: string;
    lastName: string;
    middleName?: string;
    fullName: string;
    phoneNumber: string;
    email?: string;
    address?: string;
    dateOfBirth?: string;
    gender?: string;
  };
  insurance: {
    provider: string;
    code: string;
    type: string;
    policyNumber: string;
    groupNumber?: string;
    subscriberName?: string;
    coveragePercentage: number;
    validFrom?: string;
    validUntil?: string;
  };
  assignedStaff: {
    doctor: string | null;
    nurse: string | null;
  };
  vitalSigns?: {
    bloodPressure?: string;
    temperature?: number;
    pulse?: number;
    weight?: number;
    height?: number;
    bmi?: number;
  };
  consultation: {
    chiefComplaint?: string;
    historyOfPresentIllness?: string;
    physicalExamination?: string;
    diagnosis?: string;
    treatmentPlan?: string;
    followUpInstructions?: string;
    doctorNotes?: string;
  };
  services: {
    labTests: any[];
    prescriptions: any[];
  };
  billing: {
    labTestsTotal: number;
    prescriptionsTotal: number;
    subtotal: number;
    totalAmount: number;
    insuranceCoverage: number;
    patientResponsibility: number;
    billingStatus: string;
    paymentStatus: string;
  };
}

const InsurancePatientData = () => {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [insurances, setInsurances] = useState<Insurance[]>([]);
  const [selectedInsurance, setSelectedInsurance] = useState<string | undefined>(undefined);
  const [patientData, setPatientData] = useState<PatientVisitData[]>([]);
  const [enrolledCount, setEnrolledCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);
  const [exportLoading, setExportLoading] = useState(false);
  
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedVisitDetail, setSelectedVisitDetail] = useState<VisitDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!session) return;
    
    const allowedRoles = [UserRole.ADMIN, UserRole.MANAGER, UserRole.ACCOUNTING, UserRole.BILLING];
    if (!allowedRoles.includes(session.user.role as UserRole)) {
      router.push(all_routes.dashboard);
      return;
    }

    fetchInsurances();
  }, [session, router]);

  useEffect(() => {
    const insuranceParam = searchParams?.get('insurance');
    if (insuranceParam && insurances.length > 0) {
      setSelectedInsurance(insuranceParam);
      fetchPatientData(insuranceParam);
    }
  }, [searchParams, insurances]);

  const fetchInsurances = async () => {
    try {
      const response = await apiClient.get("/api/insurance");
      setInsurances((response as any) || []);
    } catch (error) {
      console.error("Failed to fetch insurances:", error);
    }
  };

  const fetchPatientData = async (insuranceId: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ insuranceId });
      
      if (searchText) {
        params.append('search', searchText);
      }
      
      if (dateRange && dateRange[0] && dateRange[1]) {
        params.append('startDate', dateRange[0].format('YYYY-MM-DD'));
        params.append('endDate', dateRange[1].format('YYYY-MM-DD'));
      }

      const response = await apiClient.get<{
        data?: PatientVisitData[];
        enrolledPatients?: { _id: string }[];
      }>(`/api/insurance/patient-data?${params.toString()}`);
      setPatientData(response.data || []);
      setEnrolledCount(response.enrolledPatients?.length ?? response.data?.length ?? 0);
    } catch (error) {
      console.error("Failed to fetch patient data:", error);
      setPatientData([]);
      setEnrolledCount(0);
    } finally {
      setLoading(false);
    }
  };

  const fetchVisitDetails = async (visitId: string) => {
    setDetailLoading(true);
    try {
      const response = await apiClient.get<{ data: VisitDetail }>(`/api/insurance/patient-data/${visitId}`);
      setSelectedVisitDetail(response.data);
      setDetailModalVisible(true);
    } catch (error) {
      console.error("Failed to fetch visit details:", error);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleInsuranceChange = (insuranceId: string) => {
    setSelectedInsurance(insuranceId);
    if (insuranceId) {
      fetchPatientData(insuranceId);
    } else {
      setPatientData([]);
      setEnrolledCount(0);
    }
  };

  const handleSearch = () => {
    if (selectedInsurance) {
      fetchPatientData(selectedInsurance);
    }
  };

  const handleExport = async () => {
    if (!selectedInsurance) return;
    
    setExportLoading(true);
    try {
      const params = new URLSearchParams({ insuranceId: selectedInsurance });
      
      if (searchText) {
        params.append('search', searchText);
      }
      
      if (dateRange && dateRange[0] && dateRange[1]) {
        params.append('startDate', dateRange[0].format('YYYY-MM-DD'));
        params.append('endDate', dateRange[1].format('YYYY-MM-DD'));
      }

      const response = await fetch(`/api/insurance/patient-data/export?${params.toString()}`, {
        method: 'GET',
      });

      if (!response.ok) {
        throw new Error('Export failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      
      const insurance = insurances.find(ins => ins._id === selectedInsurance);
      const fileName = `insurance_patient_data_${insurance?.code || 'unknown'}_${dayjs().format('YYYY-MM-DD')}.csv`;
      a.download = fileName;
      
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Failed to export data:", error);
    } finally {
      setExportLoading(false);
    }
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Insurance_Claim_${selectedVisitDetail?.visit?.visitNumber || 'Report'}`,
  });

  const columns = [
    {
      title: "Patient ID",
      dataIndex: ["patient", "patientId"],
      key: "patientId",
      render: (text: string) => <span className="fw-medium">{text}</span>,
    },
    {
      title: "Patient Name",
      key: "patientName",
      render: (_: any, record: PatientVisitData) => (
        <div>
          <div className="fw-medium">{`${record.patient.firstName} ${record.patient.lastName}`}</div>
          <div className="text-muted small">{record.patient.phoneNumber}</div>
        </div>
      ),
    },
    {
      title: "Policy Number",
      dataIndex: ["insurance", "policyNumber"],
      key: "policyNumber",
    },
    {
      title: "Visit Number",
      dataIndex: "visitNumber",
      key: "visitNumber",
      render: (text: string | null) =>
        text ? <span className="badge bg-primary-transparent">{text}</span> : <span className="text-muted">—</span>,
    },
    {
      title: "Visit Date",
      dataIndex: "visitDate",
      key: "visitDate",
      render: (date: Date | null) =>
        date ? dayjs(date).format('MMM DD, YYYY') : <span className="text-muted">No visits yet</span>,
      sorter: (a: PatientVisitData, b: PatientVisitData) =>
        (a.visitDate ? new Date(a.visitDate).getTime() : 0) - (b.visitDate ? new Date(b.visitDate).getTime() : 0),
    },
    {
      title: "Services",
      key: "services",
      render: (_: any, record: PatientVisitData) => {
        const services = record.services;
        const serviceCount = 
          (services.consultations?.length || 0) +
          (services.labTests?.length || 0) +
          (services.prescriptions?.length || 0) +
          (services.procedures?.length || 0);
        
        return (
          <div>
            {services.consultations && services.consultations.length > 0 && (
              <Tag color="blue">Consultations: {services.consultations.length}</Tag>
            )}
            {services.labTests && services.labTests.length > 0 && (
              <Tag color="green">Lab Tests: {services.labTests.length}</Tag>
            )}
            {services.prescriptions && services.prescriptions.length > 0 && (
              <Tag color="orange">Drugs: {services.prescriptions.length}</Tag>
            )}
            {serviceCount === 0 && <span className="text-muted">No services</span>}
          </div>
        );
      },
    },
    {
      title: "Total Expenses",
      dataIndex: "totalExpenses",
      key: "totalExpenses",
      render: (amount: number) => (
        <span className="fw-medium text-success">₦{amount?.toLocaleString() || '0.00'}</span>
      ),
      sorter: (a: PatientVisitData, b: PatientVisitData) => 
        (a.totalExpenses || 0) - (b.totalExpenses || 0),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status: string) => {
        const color =
          status === 'completed'
            ? 'success'
            : status === 'in_progress'
              ? 'warning'
              : status === 'enrolled'
                ? 'processing'
                : 'default';
        return <Tag color={color}>{status?.replace('_', ' ').toUpperCase()}</Tag>;
      },
    },
    {
      title: "Actions",
      key: "actions",
      width: 100,
      render: (_: any, record: PatientVisitData) =>
        record.rowType === 'patient' || !record.visitNumber ? (
          <span className="text-muted small">Enrolled</span>
        ) : (
          <Button
            type="primary"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => fetchVisitDetails(record._id)}
            loading={detailLoading}
          >
            View
          </Button>
        ),
    },
  ];

  const allowedRoles = [UserRole.ADMIN, UserRole.MANAGER, UserRole.ACCOUNTING, UserRole.BILLING];
  if (!session || !allowedRoles.includes(session.user.role as UserRole)) {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="alert alert-danger" role="alert">
            <i className="ti ti-alert-circle me-2"></i>
            You do not have permission to access Insurance Patient Data.
          </div>
        </div>
        <CommonFooter />
      </div>
    );
  }

  return (
    <div className="page-wrapper">
      <div className="content">
        <div className="d-flex align-items-center justify-content-between mb-4">
          <div>
            <h4 className="mb-1">Insurance Patient Data</h4>
            <p className="text-muted mb-0">View patient activities and expenses by insurance provider</p>
          </div>
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            onClick={handleExport}
            disabled={!selectedInsurance || enrolledCount === 0}
            loading={exportLoading}
          >
            Export to CSV
          </Button>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="row mb-4 g-3">
              <div className="col-md-4">
                <label className="form-label fw-semibold mb-2">
                  <SafetyOutlined className="me-2" />
                  Select Insurance Provider
                </label>
                <Select
                  placeholder="Choose an insurance provider"
                  style={{ width: '100%' }}
                  onChange={handleInsuranceChange}
                  value={selectedInsurance}
                  size="large"
                  showSearch
                  filterOption={(input, option) =>
                    (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                  }
                  options={insurances.map(insurance => ({
                    value: insurance._id,
                    label: `${insurance.name} (${insurance.code})`,
                  }))}
                />
              </div>
              
              {selectedInsurance && (
                <>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold mb-2">Search Patient</label>
                    <Input
                      placeholder="Patient name, ID, or policy..."
                      prefix={<SearchOutlined />}
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      onPressEnter={handleSearch}
                      size="large"
                      allowClear
                    />
                  </div>
                  
                  <div className="col-md-3">
                    <label className="form-label fw-semibold mb-2">Date Range</label>
                    <RangePicker
                      style={{ width: '100%' }}
                      value={dateRange}
                      onChange={(dates) => setDateRange(dates)}
                      size="large"
                    />
                  </div>
                  
                  <div className="col-md-2 d-flex align-items-end">
                    <Button
                      type="primary"
                      icon={<SearchOutlined />}
                      onClick={handleSearch}
                      size="large"
                      block
                    >
                      Search
                    </Button>
                  </div>
                </>
              )}
            </div>

            {loading ? (
              <div className="text-center py-5">
                <Spin size="large" />
                <p className="text-muted mt-3">Loading patient data...</p>
              </div>
            ) : selectedInsurance ? (
              <>
                <div className="mb-3">
                  <span className="text-muted">
                    <strong>{enrolledCount}</strong> patient(s) enrolled under this insurance
                    {patientData.length > 0 && (
                      <span className="ms-2">
                        | {patientData.filter((r) => r.rowType !== 'patient' && r.visitNumber).length} visit(s)
                        {' '}| Total Expenses:{' '}
                        <strong className="text-success">
                          ₦{patientData.reduce((sum, item) => sum + (item.totalExpenses || 0), 0).toLocaleString()}
                        </strong>
                      </span>
                    )}
                  </span>
                </div>
                
                <Table
                  columns={columns}
                  dataSource={patientData}
                  rowKey="_id"
                  pagination={{
                    total: patientData.length,
                    pageSize: 20,
                    showSizeChanger: true,
                    showTotal: (total) => `Total ${total} row(s)`,
                  }}
                  scroll={{ x: 1200 }}
                />
              </>
            ) : (
              <div className="text-center py-5">
                <SafetyOutlined style={{ fontSize: 64, color: '#ccc' }} />
                <p className="text-muted mt-3">Select an insurance provider to view patient data</p>
              </div>
            )}
          </div>
        </div>
      </div>
      <CommonFooter />

      <Modal
        title={
          <div className="d-flex align-items-center justify-content-between">
            <span>
              <FileTextOutlined className="me-2" />
              Patient Visit Details
            </span>
          </div>
        }
        open={detailModalVisible}
        onCancel={() => {
          setDetailModalVisible(false);
          setSelectedVisitDetail(null);
        }}
        width={900}
        footer={[
          <Button key="close" onClick={() => setDetailModalVisible(false)}>
            Close
          </Button>,
          <Button
            key="print"
            type="primary"
            icon={<PrinterOutlined />}
            onClick={() => handlePrint()}
          >
            Print Claim
          </Button>,
        ]}
      >
        {detailLoading ? (
          <div className="text-center py-5">
            <Spin size="large" />
            <p className="text-muted mt-3">Loading visit details...</p>
          </div>
        ) : selectedVisitDetail ? (
          <div ref={printRef} className="p-3">
            <div className="text-center mb-4 d-none d-print-block">
              <h3>Insurance Claim Report</h3>
              <p className="text-muted">Generated on {dayjs().format('MMMM DD, YYYY')}</p>
            </div>

            <Descriptions title="Patient Information" bordered column={2} size="small" className="mb-4">
              <Descriptions.Item label="Patient ID">{selectedVisitDetail.patient.patientId}</Descriptions.Item>
              <Descriptions.Item label="Full Name">{selectedVisitDetail.patient.fullName}</Descriptions.Item>
              <Descriptions.Item label="Phone">{selectedVisitDetail.patient.phoneNumber}</Descriptions.Item>
              <Descriptions.Item label="Email">{selectedVisitDetail.patient.email || 'N/A'}</Descriptions.Item>
              <Descriptions.Item label="Gender">{selectedVisitDetail.patient.gender || 'N/A'}</Descriptions.Item>
              <Descriptions.Item label="Date of Birth">
                {selectedVisitDetail.patient.dateOfBirth 
                  ? dayjs(selectedVisitDetail.patient.dateOfBirth).format('MMM DD, YYYY')
                  : 'N/A'}
              </Descriptions.Item>
            </Descriptions>

            <Descriptions title="Insurance Information" bordered column={2} size="small" className="mb-4">
              <Descriptions.Item label="Provider">{selectedVisitDetail.insurance.provider}</Descriptions.Item>
              <Descriptions.Item label="Provider Code">{selectedVisitDetail.insurance.code}</Descriptions.Item>
              <Descriptions.Item label="Type">{selectedVisitDetail.insurance.type}</Descriptions.Item>
              <Descriptions.Item label="Policy Number">{selectedVisitDetail.insurance.policyNumber}</Descriptions.Item>
              <Descriptions.Item label="Coverage">
                <Tag color="blue">{selectedVisitDetail.insurance.coveragePercentage}%</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Subscriber">{selectedVisitDetail.insurance.subscriberName || 'Self'}</Descriptions.Item>
            </Descriptions>

            <Descriptions title="Visit Information" bordered column={2} size="small" className="mb-4">
              <Descriptions.Item label="Visit Number">
                <Tag color="purple">{selectedVisitDetail.visit.visitNumber}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Visit Date">
                {dayjs(selectedVisitDetail.visit.visitDate).format('MMM DD, YYYY')}
              </Descriptions.Item>
              <Descriptions.Item label="Visit Type">
                {selectedVisitDetail.visit.visitType?.replace('_', ' ').toUpperCase()}
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={selectedVisitDetail.visit.status === 'completed' ? 'green' : 'orange'}>
                  {selectedVisitDetail.visit.status?.replace('_', ' ').toUpperCase()}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Attending Doctor">
                {selectedVisitDetail.assignedStaff.doctor || 'N/A'}
              </Descriptions.Item>
              <Descriptions.Item label="Nurse">
                {selectedVisitDetail.assignedStaff.nurse || 'N/A'}
              </Descriptions.Item>
            </Descriptions>

            {selectedVisitDetail.consultation.diagnosis && (
              <>
                <Divider orientation="left">
                  <FileTextOutlined className="me-2" />
                  Consultation Details
                </Divider>
                <div className="mb-4 p-3 bg-light rounded">
                  {selectedVisitDetail.consultation.chiefComplaint && (
                    <p><strong>Chief Complaint:</strong> {selectedVisitDetail.consultation.chiefComplaint}</p>
                  )}
                  <p><strong>Diagnosis:</strong> {selectedVisitDetail.consultation.diagnosis}</p>
                  {selectedVisitDetail.consultation.treatmentPlan && (
                    <p><strong>Treatment Plan:</strong> {selectedVisitDetail.consultation.treatmentPlan}</p>
                  )}
                </div>
              </>
            )}

            {selectedVisitDetail.services.labTests.length > 0 && (
              <>
                <Divider orientation="left">
                  <ExperimentOutlined className="me-2" />
                  Laboratory Tests
                </Divider>
                <table className="table table-bordered table-sm mb-4">
                  <thead className="table-light">
                    <tr>
                      <th>Test Name</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th className="text-end">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedVisitDetail.services.labTests.map((test: any, index: number) => (
                      <tr key={index}>
                        <td>{test.testName || test.serviceName}</td>
                        <td>{test.category || 'General'}</td>
                        <td>
                          <Tag color={test.status === 'completed' ? 'green' : 'orange'}>
                            {test.status?.toUpperCase() || 'PENDING'}
                          </Tag>
                        </td>
                        <td className="text-end">₦{(test.price || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                    <tr className="table-light fw-bold">
                      <td colSpan={3} className="text-end">Lab Tests Total:</td>
                      <td className="text-end">₦{selectedVisitDetail.billing.labTestsTotal.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              </>
            )}

            {selectedVisitDetail.services.prescriptions.length > 0 && (
              <>
                <Divider orientation="left">
                  <MedicineBoxOutlined className="me-2" />
                  Prescriptions / Medications
                </Divider>
                <table className="table table-bordered table-sm mb-4">
                  <thead className="table-light">
                    <tr>
                      <th>Drug Name</th>
                      <th>Dosage</th>
                      <th>Frequency</th>
                      <th>Quantity</th>
                      <th className="text-end">Unit Price</th>
                      <th className="text-end">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedVisitDetail.services.prescriptions.map((drug: any, index: number) => (
                      <tr key={index}>
                        <td>{drug.drugName}</td>
                        <td>{drug.dosage || '-'}</td>
                        <td>{drug.frequency || '-'}</td>
                        <td>{drug.quantity || 1}</td>
                        <td className="text-end">₦{(drug.unitPrice || 0).toLocaleString()}</td>
                        <td className="text-end">₦{(drug.totalPrice || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                    <tr className="table-light fw-bold">
                      <td colSpan={5} className="text-end">Prescriptions Total:</td>
                      <td className="text-end">₦{selectedVisitDetail.billing.prescriptionsTotal.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              </>
            )}

            <Divider orientation="left">Billing Summary</Divider>
            <div className="row">
              <div className="col-md-6 offset-md-6">
                <table className="table table-bordered">
                  <tbody>
                    <tr>
                      <td>Lab Tests:</td>
                      <td className="text-end">₦{selectedVisitDetail.billing.labTestsTotal.toLocaleString()}</td>
                    </tr>
                    <tr>
                      <td>Prescriptions:</td>
                      <td className="text-end">₦{selectedVisitDetail.billing.prescriptionsTotal.toLocaleString()}</td>
                    </tr>
                    <tr className="table-secondary fw-bold">
                      <td>Total Amount:</td>
                      <td className="text-end">₦{selectedVisitDetail.billing.totalAmount.toLocaleString()}</td>
                    </tr>
                    <tr className="table-info">
                      <td>Insurance Coverage ({selectedVisitDetail.insurance.coveragePercentage}%):</td>
                      <td className="text-end text-success">
                        - ₦{selectedVisitDetail.billing.insuranceCoverage.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="table-warning fw-bold">
                      <td>Patient Responsibility:</td>
                      <td className="text-end">₦{selectedVisitDetail.billing.patientResponsibility.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default InsurancePatientData;
