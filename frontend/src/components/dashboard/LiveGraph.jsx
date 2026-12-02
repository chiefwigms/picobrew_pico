import { useEffect, useRef } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
)

const graphConfig = {
  brew: {
    title: 'Brew Temperature',
    color: '#f59e0b',
    bgColor: 'rgba(245, 158, 11, 0.1)',
  },
  ferm: {
    title: 'Fermentation',
    color: '#3b82f6',
    bgColor: 'rgba(59, 130, 246, 0.1)',
  },
  tilt: {
    title: 'Tilt Hydrometer',
    color: '#10b981',
    bgColor: 'rgba(16, 185, 129, 0.1)',
  },
  ispindel: {
    title: 'iSpindel',
    color: '#8b5cf6',
    bgColor: 'rgba(139, 92, 246, 0.1)',
  },
  still: {
    title: 'Distillation',
    color: '#ef4444',
    bgColor: 'rgba(239, 68, 68, 0.1)',
  },
}

export default function LiveGraph({ data, type = 'brew' }) {
  const config = graphConfig[type] || graphConfig.brew
  const chartRef = useRef(null)

  if (!data || !data.series) {
    return (
      <div className="h-48 flex items-center justify-center text-zinc-500 text-sm">
        No graph data available
      </div>
    )
  }

  const chartData = {
    labels: data.series[0]?.data.map((_, i) => i) || [],
    datasets: data.series.map((series, index) => ({
      label: series.name,
      data: series.data.map(d => d[1]),
      borderColor: getSeriesColor(index),
      backgroundColor: getSeriesColor(index, 0.1),
      fill: index === 0,
      tension: 0.3,
      pointRadius: 0,
      pointHoverRadius: 4,
    })),
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: data.series.length > 1,
        position: 'top',
        labels: {
          color: '#a1a1aa',
          boxWidth: 12,
          padding: 8,
          font: { size: 11 },
        },
      },
      tooltip: {
        backgroundColor: '#1a1a1a',
        titleColor: '#fff',
        bodyColor: '#a1a1aa',
        borderColor: '#333',
        borderWidth: 1,
        padding: 12,
        cornerRadius: 8,
      },
    },
    scales: {
      x: {
        display: false,
      },
      y: {
        grid: {
          color: 'rgba(255, 255, 255, 0.05)',
        },
        ticks: {
          color: '#71717a',
          font: { size: 10 },
        },
      },
    },
    animation: {
      duration: 300,
    },
  }

  return (
    <div className="h-48">
      <Line ref={chartRef} data={chartData} options={options} />
    </div>
  )
}

function getSeriesColor(index, alpha = 1) {
  const colors = [
    `rgba(245, 158, 11, ${alpha})`,
    `rgba(59, 130, 246, ${alpha})`,
    `rgba(16, 185, 129, ${alpha})`,
    `rgba(139, 92, 246, ${alpha})`,
    `rgba(239, 68, 68, ${alpha})`,
  ]
  return colors[index % colors.length]
}