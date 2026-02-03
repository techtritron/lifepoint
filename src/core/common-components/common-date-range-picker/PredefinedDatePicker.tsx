"use client";
import { useState, useMemo, useRef, useEffect } from 'react';

function formatDate(date: Date) {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
  });
}

type DateRange = {
  label: string;
  startDate: Date;
  endDate: Date;
};

export default function PredefinedDatePicker() {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  const dateRanges = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    return {
      startOfToday,
      endOfToday,
      startOfMonth,
      endOfMonth,
      startOfLastMonth,
      endOfLastMonth,
      now
    };
  }, []);

  const predefinedRanges: DateRange[] = useMemo(() => [
    {
      label: 'Today',
      startDate: dateRanges.startOfToday,
      endDate: dateRanges.endOfToday,
    },
    {
      label: 'Yesterday',
      startDate: new Date(dateRanges.now.getFullYear(), dateRanges.now.getMonth(), dateRanges.now.getDate() - 1, 0, 0, 0, 0),
      endDate: new Date(dateRanges.now.getFullYear(), dateRanges.now.getMonth(), dateRanges.now.getDate() - 1, 23, 59, 59, 999),
    },
    {
      label: 'Last 7 Days',
      startDate: new Date(dateRanges.now.getFullYear(), dateRanges.now.getMonth(), dateRanges.now.getDate() - 6, 0, 0, 0, 0),
      endDate: dateRanges.endOfToday,
    },
    {
      label: 'Last 30 Days',
      startDate: new Date(dateRanges.now.getFullYear(), dateRanges.now.getMonth(), dateRanges.now.getDate() - 29, 0, 0, 0, 0),
      endDate: dateRanges.endOfToday,
    },
    {
      label: 'This Month',
      startDate: dateRanges.startOfMonth,
      endDate: dateRanges.endOfMonth,
    },
    {
      label: 'Last Month',
      startDate: dateRanges.startOfLastMonth,
      endDate: dateRanges.endOfLastMonth,
    },
  ], [dateRanges]);

  const [selectedRange, setSelectedRange] = useState<DateRange>(predefinedRanges[0]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRangeSelect = (range: DateRange) => {
    setSelectedRange(range);
    setIsOpen(false);
  };

  const displayValue = `${formatDate(selectedRange.startDate)} - ${formatDate(selectedRange.endDate)}`;

  return (
    <div className="reportrange-picker bg-white d-flex align-items-center position-relative" ref={dropdownRef}>
      <div 
        className="d-flex align-items-center cursor-pointer" 
        onClick={() => setIsOpen(!isOpen)}
        style={{ cursor: 'pointer' }}
      >
        <i className="ti ti-calendar text-body fs-14 me-1" />
        <span className="reportrange-picker-field">
          {displayValue}
        </span>
        <i className={`ti ti-chevron-${isOpen ? 'up' : 'down'} text-body fs-14 ms-1`} />
      </div>
      
      {isOpen && (
        <div 
          className="position-absolute bg-white border rounded shadow-sm py-1"
          style={{ 
            top: '100%', 
            right: 0, 
            minWidth: '160px', 
            zIndex: 1000,
            marginTop: '4px'
          }}
        >
          {predefinedRanges.map((range) => (
            <div
              key={range.label}
              className={`px-3 py-2 cursor-pointer ${selectedRange.label === range.label ? 'bg-primary text-white' : 'hover-bg-light'}`}
              onClick={() => handleRangeSelect(range)}
              style={{ 
                cursor: 'pointer',
                transition: 'background-color 0.15s ease'
              }}
              onMouseEnter={(e) => {
                if (selectedRange.label !== range.label) {
                  e.currentTarget.style.backgroundColor = '#f8f9fa';
                }
              }}
              onMouseLeave={(e) => {
                if (selectedRange.label !== range.label) {
                  e.currentTarget.style.backgroundColor = '';
                }
              }}
            >
              <span className="fw-medium">{range.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
