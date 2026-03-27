const pump215 = { a0: 47.03809524, a1: -0.0135873, a2: 0.00018667, a3: -0.00000676 };
const pump165 = { a0: 27.76349206, a1: -0.00845503, a2: 0.0001854, a3: -0.00000913 };

function lerp(a, b, t) { return a + (b - a) * t; }

function interpolatePump(diameter) {
  const t = Math.max(0, Math.min(1, (diameter - 165) / 50));
  return {
    a0: lerp(pump165.a0, pump215.a0, t),
    a1: lerp(pump165.a1, pump215.a1, t),
    a2: lerp(pump165.a2, pump215.a2, t),
    a3: lerp(pump165.a3, pump215.a3, t),
  };
}

function systemCoeffs(D) {
  const b0 = Math.max(-1.025 + 0.0076 * D, 0);
  const b1 = 1.474705 - 0.0390597427 * D + 0.0003509472 * D * D - 0.0000010591 * D * D * D;
  const b2 = 0.180061 - 0.0053589827 * D + 0.0000528168 * D * D - 0.0000001716 * D * D * D;
  return { b0, b1, b2 };
}

function pumpHead(flow, c) {
  return c.a0 + c.a1 * flow + c.a2 * flow * flow + c.a3 * flow * flow * flow;
}

function systemHead(flow, staticHead, pipeDiameter) {
  const c = systemCoeffs(pipeDiameter);
  return staticHead + c.b0 + c.b1 * flow + c.b2 * flow * flow;
}

function solveOperatingPoint(pump, staticHead, pipeDiameter) {
  let best = null;
  for (let q = 0; q <= 160; q += 1) {
    const ph = pumpHead(q, pump);
    const sh = systemHead(q, staticHead, pipeDiameter);
    const diff = Math.abs(ph - sh);
    if (!best || diff < best.diff) best = { flow:q, head:(ph+sh)/2, diff, pump:ph, system:sh };
  }
  return best;
}

const ctx = document.getElementById('chart').getContext('2d');
const gridColor = 'rgba(196, 212, 255, 0.14)';
const tickColor = '#d9e4ff';

const chart = new Chart(ctx, {
  type: 'line',
  data: { datasets: [] },
  options: {
    animation: false,
    responsive: true,
    maintainAspectRatio: false,
    parsing: false,
    interaction: { mode: 'nearest', intersect: false },
    plugins: {
      legend: {
        labels: {
          color: tickColor,
          boxWidth: 18,
          boxHeight: 2,
          usePointStyle: false,
          padding: 18,
          font: { size: 13, weight: '700' }
        }
      },
      tooltip: {
        enabled: true,
        backgroundColor: 'rgba(9,20,55,.96)',
        borderColor: 'rgba(122,173,255,.25)',
        borderWidth: 1,
        titleColor: '#fff',
        bodyColor: '#e8efff',
        callbacks: {
          label: function(context) {
            return `${context.dataset.label}: ${Number(context.parsed.y).toFixed(2)}`;
          }
        }
      }
    },
    scales: {
      x: {
        type: 'linear',
        min: 0,
        max: 160,
        grid: { color: gridColor },
        ticks: { color: tickColor, stepSize: 20 },
        title: { display: true, text: 'Flow rate (m³/h)', color: tickColor, font: { size: 13, weight: '700' } }
      },
      y: {
        min: 0,
        max: 80,
        grid: { color: gridColor },
        ticks: { color: tickColor, stepSize: 10 },
        title: { display: true, text: 'Head (mVP)', color: tickColor, font: { size: 13, weight: '700' } }
      }
    }
  }
});

function setPair(idRange, idNum) {
  const range = document.getElementById(idRange);
  const num = document.getElementById(idNum);
  const syncFromRange = () => { num.value = range.value; update(); };
  const syncFromNum = () => {
    let v = Number(num.value);
    const min = Number(num.min), max = Number(num.max);
    if (isNaN(v)) return;
    v = Math.max(min, Math.min(max, v));
    num.value = v;
    range.value = v;
    update();
  };
  range.addEventListener('input', syncFromRange);
  num.addEventListener('input', syncFromNum);
}

function update() {
  const staticHead = Number(document.getElementById('staticHead').value);
  const pipeDiameter = Number(document.getElementById('pipeDiameter').value);
  const pumpDiameter = Number(document.getElementById('pumpDiameter').value);

  const pump = interpolatePump(pumpDiameter);
  const point = solveOperatingPoint(pump, staticHead, pipeDiameter);

  const pumpPts = [], systemPts = [];
  for (let q = 0; q <= 160; q += 1) {
    pumpPts.push({ x:q, y:pumpHead(q, pump) });
    systemPts.push({ x:q, y:systemHead(q, staticHead, pipeDiameter) });
  }

  const eff = 0.60;
  const powerKw = point ? ((point.flow * point.head / 3600) * 9.81 / eff) : null;

  chart.data.datasets = [
    {
      label: 'Pump curve',
      data: pumpPts,
      borderColor: '#2aa6ff',
      backgroundColor: '#2aa6ff',
      borderWidth: 3,
      pointRadius: 0,
      tension: 0.18
    },
    {
      label: 'System curve',
      data: systemPts,
      borderColor: '#73dbff',
      backgroundColor: '#73dbff',
      borderWidth: 3,
      pointRadius: 0,
      tension: 0.18
    },
    ...(point ? [{
      label: 'Operating point',
      data: [{x: point.flow, y: point.head}],
      showLine: false,
      borderColor: '#2bd4a3',
      backgroundColor: '#2bd4a3',
      pointRadius: 7,
      pointHoverRadius: 8
    }] : [])
  ];
  chart.update();

  document.getElementById('flowVal').textContent = point ? point.flow.toFixed(0) : '—';
  document.getElementById('headVal').textContent = point ? point.head.toFixed(2) : '—';
  document.getElementById('powerVal').textContent = powerKw ? powerKw.toFixed(2) : '—';
  document.getElementById('heroHead').textContent = point ? point.head.toFixed(2) : '—';

  const ok = !!point;
  document.getElementById('statusBadge').textContent = ok ? 'Operating point found' : 'Out of range';
  document.getElementById('resultBadge').textContent = ok ? 'Valid operating point' : 'Out of range';
}

document.getElementById('resetBtn').addEventListener('click', () => {
  const defaults = { staticHead: 25, pipeDiameter: 85, pumpDiameter: 200 };
  document.getElementById('staticHead').value = defaults.staticHead;
  document.getElementById('staticHeadNum').value = defaults.staticHead;
  document.getElementById('pipeDiameter').value = defaults.pipeDiameter;
  document.getElementById('pipeDiameterNum').value = defaults.pipeDiameter;
  document.getElementById('pumpDiameter').value = defaults.pumpDiameter;
  document.getElementById('pumpDiameterNum').value = defaults.pumpDiameter;
  update();
});

setPair('staticHead', 'staticHeadNum');
setPair('pipeDiameter', 'pipeDiameterNum');
setPair('pumpDiameter', 'pumpDiameterNum');
update();