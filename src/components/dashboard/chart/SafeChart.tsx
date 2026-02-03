"use client";
import { useState, useEffect, useRef, memo } from "react";
import type { ApexOptions } from "apexcharts";

interface SafeChartProps {
  options: ApexOptions;
  series: ApexAxisChartSeries | ApexNonAxisChartSeries;
  type: "line" | "area" | "bar" | "pie" | "donut" | "radialBar" | "scatter" | "bubble" | "heatmap" | "candlestick" | "boxPlot" | "radar" | "polarArea" | "rangeBar" | "rangeArea" | "treemap";
  height?: number | string;
  width?: number | string;
}

const SafeChart = memo(function SafeChart({ options, series, type, height, width }: SafeChartProps) {
  const [mounted, setMounted] = useState(false);
  const chartRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isCancelled = false;
    
    const loadChart = async () => {
      if (isCancelled) return;
      
      try {
        const ApexCharts = (await import("apexcharts")).default;
        
        if (isCancelled || !containerRef.current) return;
        
        if (chartRef.current) {
          chartRef.current.destroy();
        }
        
        const chartOptions: ApexOptions = {
          ...options,
          chart: {
            ...options.chart,
            type,
            height: height || options.chart?.height,
            width: width || options.chart?.width,
          },
          series,
        };
        
        chartRef.current = new ApexCharts(containerRef.current, chartOptions);
        await chartRef.current.render();
        
        if (!isCancelled) {
          setMounted(true);
        }
      } catch (error) {
        console.error("[SafeChart] Failed to load chart:", error);
      }
    };
    
    loadChart();
    
    return () => {
      isCancelled = true;
      if (chartRef.current) {
        try {
          chartRef.current.destroy();
        } catch (e) {
        }
        chartRef.current = null;
      }
    };
  }, [options, series, type, height, width]);

  return (
    <div 
      ref={containerRef} 
      style={{ 
        minHeight: typeof height === 'number' ? height : 54,
        opacity: mounted ? 1 : 0,
        transition: 'opacity 0.2s ease-in-out'
      }} 
    />
  );
});

export default SafeChart;
