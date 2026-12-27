/**
 * Calculate Air Quality Index (AQI) using only MQ-135 ADC raw value.
 * Converts raw ADC value (0 to maxAdc) to a 0-100 scale.
 *
 * Default maxAdc is 4095 (standard 12-bit ADC on ESP32),
 * or configurable via MQ135_MAX_ADC environment variable.
 */
export function calculateAirQuality(input1, input2) {
  // Support calculateAirQuality(mq135Raw, maxAdc) and legacy calculateAirQuality(dustDensity, mq135Raw)
  let mq135Raw = input1;
  let maxAdc = 4095;

  if (input2 !== undefined) {
    if (Number(input2) > 100) {
      // Legacy signature: calculateAirQuality(dustDensity, mq135Raw)
      mq135Raw = input2;
    } else {
      maxAdc = Number(input2);
    }
  }

  const max = Number(process.env.MQ135_MAX_ADC || maxAdc || 4095);
  const raw = Math.max(0, Math.min(Number(mq135Raw || 0), max));
  const score = Math.round((raw / max) * 100);

  return describeAirQuality(score);
}

// Prototype scale: 0.20 mg/m³ maps to 100. The higher input sets the score.
export function calculateAppAirQuality(mq135Raw, dustDensity) {
  const gasScore = calculateAirQuality(mq135Raw).score;
  const dustScore = Math.round(Math.min(1, dustDensity / 0.20) * 100);
  return describeAirQuality(Math.max(gasScore, dustScore));
}

function describeAirQuality(score) {
  let level;

  if (score <= 25) {
    level = "Good";
  } else if (score <= 50) {
    level = "Moderate";
  } else if (score <= 75) {
    level = "Poor";
  } else {
    level = "Very Poor";
  }

  return {
    score,
    level,
  };
}
