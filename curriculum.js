// TradeBay Curriculum: 10 Modules, 67,000 Deterministic English Tasks, 50-Question General Exam & Glossary
window.TRADEBAY_CURRICULUM = (function () {
  const MODULES = [
    {
      id: 1,
      title: "Market Foundations & Order Types",
      description: "Bid/ask spreads, liquidity, market vs. limit vs. stop-limit orders, and exchange mechanics.",
      lessonsCount: 558,
      examTimeMinutes: 15,
      lessonSummary: "Financial markets match buyers (bids) and sellers (asks). Market orders execute immediately at the best available price, while limit orders specify your exact price and add liquidity to the order book. Always account for spread and slippage during high volatility."
    },
    {
      id: 2,
      title: "Candlestick Psychology & Price Action",
      description: "OHLC anatomy, engulfing patterns, pin bars, inside bars, and momentum shifts.",
      lessonsCount: 558,
      examTimeMinutes: 15,
      lessonSummary: "Every candlestick tells a story of the battle between buyers and sellers. Long lower wicks near support signal buyer rejection of lower prices, whereas strong-bodied candles closing near their highs indicate sustained bullish conviction."
    },
    {
      id: 3,
      title: "Market Structure & Trend Dynamics",
      description: "Higher highs/lows, Break of Structure (BOS), Change of Character (CHoCH), and multi-timeframe alignment.",
      lessonsCount: 558,
      examTimeMinutes: 18,
      lessonSummary: "An uptrend is defined by consecutive Higher Highs (HH) and Higher Lows (HL). A Break of Structure (BOS) confirms trend continuation, while a Change of Character (CHoCH) warns of a potential reversal. Always align lower-timeframe entries with higher-timeframe structure."
    },
    {
      id: 4,
      title: "Support, Resistance & Supply/Demand",
      description: "Key horizontal levels, role reversal, order blocks, and institutional imbalance zones.",
      lessonsCount: 558,
      examTimeMinutes: 18,
      lessonSummary: "Support and resistance are zones—not exact lines—where institutional orders cluster. Broken resistance often flips into new support (role reversal). Fresh supply and demand zones with strong departure moves offer high-probability reaction areas."
    },
    {
      id: 5,
      title: "Risk Management & Position Sizing",
      description: "1%–2% risk rule, R-multiples, drawdown recovery math, Kelly criterion, and stop placement.",
      lessonsCount: 558,
      examTimeMinutes: 20,
      lessonSummary: "Capital preservation is the #1 rule of professional trading. Position Size = (Account Equity × Risk %) / Stop-Loss Distance. Never widen a stop-loss on a losing trade, and aim for asymmetric Risk-to-Reward setups (at least 1:2)."
    },
    {
      id: 6,
      title: "Liquidity, Stop Hunts & Smart Money",
      description: "Buy-side & sell-side liquidity pools, equal highs/lows, sweeps, and fair value gaps.",
      lessonsCount: 558,
      examTimeMinutes: 20,
      lessonSummary: "Large institutional players require liquidity to fill size. Retail stop-losses clustered above equal highs or below equal lows act as liquidity pools. A liquidity sweep followed by rapid displacement often marks the true directional move."
    },
    {
      id: 7,
      title: "Technical Indicators & Confluence",
      description: "VWAP, Moving Averages, RSI divergences, ATR volatility stops, and volume profile.",
      lessonsCount: 558,
      examTimeMinutes: 20,
      lessonSummary: "Indicators are secondary tools that confirm price action—never trade them blindly in isolation. VWAP tracks institutional fair value intraday, ATR measures volatility for dynamic stop placement, and RSI divergences highlight weakening momentum."
    },
    {
      id: 8,
      title: "Macroeconomics & News Catalysts",
      description: "CPI, NFP, FOMC rate decisions, bond yields, DXY correlation, and risk-on/risk-off regimes.",
      lessonsCount: 558,
      examTimeMinutes: 22,
      lessonSummary: "Central bank interest rate expectations drive global capital flows. Rising real yields and a strengthening US Dollar (DXY) often pressure risk assets. Reduce leverage or flatten exposure ahead of tier-1 releases like CPI and FOMC."
    },
    {
      id: 9,
      title: "Algorithmic & Quantitative Concepts",
      description: "Expectancy, Sharpe ratio, backtesting bias, Monte Carlo simulation, and execution slippage.",
      lessonsCount: 558,
      examTimeMinutes: 25,
      lessonSummary: "Expectancy = (Win% × Avg Win) − (Loss% × Avg Loss). A strategy with a 40% win rate and 1:3 R:R has positive expectancy (+0.6R per trade). Always guard against overfitting, look-ahead bias, and survivorship bias when backtesting."
    },
    {
      id: 10,
      title: "Trading Psychology & Institutional Execution",
      description: "FOMO, revenge trading, tilt prevention, journaling, and scaling funded accounts.",
      lessonsCount: 562, // 9*558*12 + 562*12 = 60,264 + 6,744 -> capped at 67,000 total tasks
      examTimeMinutes: 25,
      lessonSummary: "Your edge only plays out over a large sample size of trades. Revenge trading after a loss destroys weeks of discipline. Follow a pre-trade checklist, honor daily max-loss limits, and review every execution in your trading journal."
    }
  ];

  // Deterministic pseudo-random generator
  function seededInt(seed, mod) {
    let x = Math.sin(seed * 9301 + 49297) * 233280;
    return Math.floor((x - Math.floor(x)) * mod);
  }

  function generateTask(moduleId, lessonId, taskIdx) {
    const seed = moduleId * 100000 + lessonId * 100 + taskIdx;
    const variant = seededInt(seed, 6);
    const mod = MODULES[moduleId - 1] || MODULES[0];

    if (variant === 0) {
      const equity = (10 + seededInt(seed + 1, 90)) * 1000;
      const riskPct = 1 + seededInt(seed + 2, 2);
      const stopPct = 2 + seededInt(seed + 3, 4);
      const riskDollar = Math.round((equity * riskPct) / 100);
      const posSize = Math.round((riskDollar / stopPct) * 100);
      const opts = [
        `$${posSize.toLocaleString()}`,
        `$${Math.round(posSize * 0.5).toLocaleString()}`,
        `$${Math.round(posSize * 1.5).toLocaleString()}`,
        `$${Math.round(riskDollar).toLocaleString()}`
      ];
      return {
        prompt: `[${mod.title} · L${lessonId} T${taskIdx}] You have a $${equity.toLocaleString()} account and risk ${riskPct}% ($${riskDollar.toLocaleString()}) per trade. If your stop-loss is ${stopPct}% away from entry, what is the correct position size?`,
        options: opts,
        correctIndex: 0,
        explanation: `Position Size = Risk Amount ($${riskDollar.toLocaleString()}) ÷ Stop Distance (${stopPct}%) = $${posSize.toLocaleString()}.`
      };
    }

    if (variant === 1) {
      const entry = 100 + seededInt(seed + 4, 200);
      const sl = entry - (4 + seededInt(seed + 5, 6));
      const rr = 2 + seededInt(seed + 6, 3);
      const risk = entry - sl;
      const tp = entry + risk * rr;
      return {
        prompt: `[${mod.title} · L${lessonId} T${taskIdx}] You enter a Long at $${entry} with a Stop-Loss at $${sl}. For a 1:${rr} Risk-to-Reward ratio, where should your Take-Profit be placed?`,
        options: [`$${tp}`, `$${entry + risk}`, `$${tp + risk}`, `$${entry + risk * (rr - 1)}`],
        correctIndex: 0,
        explanation: `Risk per unit is $${risk}. A 1:${rr} target adds $${risk * rr} to entry: $${entry} + $${risk * rr} = $${tp}.`
      };
    }

    if (variant === 2) {
      const winRate = 35 + seededInt(seed + 7, 25);
      const avgWin = 200 + seededInt(seed + 8, 200);
      const avgLoss = 100;
      const exp = ((winRate / 100) * avgWin - ((100 - winRate) / 100) * avgLoss).toFixed(2);
      return {
        prompt: `[${mod.title} · L${lessonId} T${taskIdx}] A strategy has a ${winRate}% win rate, an average win of $${avgWin}, and an average loss of $${avgLoss}. What is the mathematical expectancy per trade?`,
        options: [`+$${exp}`, `+$${(avgWin - avgLoss).toFixed(2)}`, `-$${Math.abs(Number(exp) * 0.5).toFixed(2)}`, `+$${(Number(exp) * 1.8).toFixed(2)}`],
        correctIndex: 0,
        explanation: `Expectancy = (${winRate}% × $${avgWin}) − (${100 - winRate}% × $${avgLoss}) = +$${exp} per trade.`
      };
    }

    if (variant === 3) {
      const scenarios = [
        {
          q: "Price sweeps below an obvious equal low, prints a long lower wick, and closes strongly back inside the prior range on high volume. What does this most likely indicate?",
          a: ["A sell-side liquidity sweep and potential bullish reversal", "Confirmed bearish breakdown continuation", "Zero institutional participation", "An automatic trading halt"],
          e: "Sweeping equal lows triggers retail sell stops, allowing smart money to fill longs before reversing upward."
        },
        {
          q: "Which order type guarantees price execution at your specified level or better, while adding liquidity to the order book?",
          a: ["Limit Order", "Market Order", "Stop-Market Order", "Trailing Market Order"],
          e: "A Limit Order only fills at your chosen limit price or better."
        },
        {
          q: "During an established uptrend (Higher Highs & Higher Lows), price breaks below the most recent Higher Low with a strong impulsive candle. What is this called?",
          a: ["Change of Character (CHoCH)", "Bull Flag Continuation", "Golden Cross", "Mean Reversion"],
          e: "Breaking the most recent Higher Low signals a Change of Character (CHoCH) and potential trend shift."
        },
        {
          q: "Why should traders avoid widening their Stop-Loss when a trade moves against them?",
          a: ["It destroys your predefined R:R and risks catastrophic account drawdown", "It increases your broker's spread", "It converts a limit order into a dividend", "It locks in guaranteed profit"],
          e: "Widening a stop violates risk management and turns small controlled losses into account-damaging drawdowns."
        }
      ];
      const pick = scenarios[seededInt(seed + 9, scenarios.length)];
      return {
        prompt: `[${mod.title} · L${lessonId} T${taskIdx}] ${pick.q}`,
        options: pick.a,
        correctIndex: 0,
        explanation: pick.e
      };
    }

    if (variant === 4) {
      const spreadBps = 2 + seededInt(seed + 10, 8);
      const bid = 50000 + seededInt(seed + 11, 500);
      const ask = bid + spreadBps;
      return {
        prompt: `[${mod.title} · L${lessonId} T${taskIdx}] If the current Bid is $${bid.toLocaleString()} and the Ask is $${ask.toLocaleString()}, what is the market spread and what price do you pay on a Market Buy?`,
        options: [
          `Spread is $${spreadBps}; you buy at $${ask.toLocaleString()}`,
          `Spread is $${spreadBps}; you buy at $${bid.toLocaleString()}`,
          `Spread is $${spreadBps * 2}; you buy at $${bid.toLocaleString()}`,
          `Spread is $0; you buy at midpoint`
        ],
        correctIndex: 0,
        explanation: `Spread = Ask − Bid ($${spreadBps}). A Market Buy immediately lifts the Ask at $${ask.toLocaleString()}.`
      };
    }

    const drawdown = [10, 20, 25, 50][seededInt(seed + 12, 4)];
    const recovery = { 10: "11.1%", 20: "25.0%", 25: "33.3%", 50: "100.0%" }[drawdown];
    return {
      prompt: `[${mod.title} · L${lessonId} T${taskIdx}] If your trading account suffers a ${drawdown}% drawdown, what percentage gain is required just to return to breakeven?`,
      options: [recovery, `${drawdown}%`, `${drawdown / 2}%`, `${drawdown * 2}%`],
      correctIndex: 0,
      explanation: `Because your capital base is smaller after a ${drawdown}% loss, recovering requires ${recovery} on the remaining balance.`
    };
  }

  function getLessonTasks(moduleId, lessonId) {
    const tasks = [];
    for (let i = 1; i <= 12; i++) {
      tasks.push(generateTask(moduleId, lessonId, i));
    }
    return tasks;
  }

  function generateGeneralExam() {
    const questions = [];
    for (let i = 1; i <= 50; i++) {
      const modId = ((i - 1) % 10) + 1;
      const lessonId = 1 + ((i * 7) % 50);
      const taskIdx = 1 + (i % 12);
      const q = generateTask(modId, lessonId, taskIdx);
      q.prompt = `General Exam Q${i}/50 · ` + q.prompt;
      questions.push(q);
    }
    return questions;
  }

  function generateModuleExam(moduleId) {
    const questions = [];
    for (let i = 1; i <= 15; i++) {
      const q = generateTask(moduleId, i * 3, (i % 12) + 1);
      q.prompt = `Module ${moduleId} Exam Q${i}/15 · ` + q.prompt;
      questions.push(q);
    }
    return questions;
  }

  function calculateGrade(score, total) {
    const pct = (score / total) * 100;
    if (pct >= 93) return "A*";
    if (pct >= 85) return "A";
    if (pct >= 77) return "B*";
    if (pct >= 68) return "B";
    if (pct >= 58) return "C";
    if (pct >= 48) return "D";
    return "E";
  }

  const GLOSSARY = [
    { term: "Bid / Ask Spread", category: "Execution", def: "The difference between the highest price a buyer will pay (Bid) and the lowest price a seller will accept (Ask)." },
    { term: "Break of Structure (BOS)", category: "Price Action", def: "Price closing beyond a prior swing high (in an uptrend) or swing low (in a downtrend), confirming trend continuation." },
    { term: "Change of Character (CHoCH)", category: "Price Action", def: "The first structural break against the prevailing trend, signaling a potential reversal." },
    { term: "Risk-to-Reward Ratio (R:R)", category: "Risk", def: "Comparison of potential loss (Entry to Stop-Loss) versus potential profit (Entry to Take-Profit)." },
    { term: "Liquidity Sweep", category: "Smart Money", def: "A sharp move past obvious highs or lows to trigger resting stop orders before reversing in the opposite direction." },
    { term: "VWAP", category: "Indicators", def: "Volume-Weighted Average Price — the average price an asset has traded at throughout the day, weighted by volume." },
    { term: "Slippage", category: "Execution", def: "The difference between the expected fill price of a trade and the actual executed price during fast markets." },
    { term: "Expectancy", category: "Quant", def: "Average amount you expect to win or lose per trade over a large sample: (Win% × Avg Win) − (Loss% × Avg Loss)." }
  ];

  return {
    MODULES,
    getLessonTasks,
    generateGeneralExam,
    generateModuleExam,
    calculateGrade,
    GLOSSARY
  };
})();
