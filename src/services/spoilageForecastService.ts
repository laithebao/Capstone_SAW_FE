import { apiClient } from './apiClient';
import type { ApiResponse } from '@/types/api';
import type { SpoilageForecastEnvelope } from '@/types/spoilageForecast';

// Route giữ tên cũ; chức năng là AI phân tích lô có nguy cơ hao hụt.
const forecastUrl = '/warehouse/spoilage-forecast';

/** Cho AI phân tích toàn kho (gọi AI và lưu kết quả). */
export async function generateSpoilageForecasts(signal: AbortSignal): Promise<SpoilageForecastEnvelope> {
  const response = await apiClient.post<ApiResponse<SpoilageForecastEnvelope>>(
    forecastUrl,
    undefined,
    { signal, timeout: 0 }
  );
  return response.data.data;
}

/** Đọc kết quả phân tích gần nhất đã lưu (không gọi lại AI). */
export async function getLatestSpoilageForecasts(signal: AbortSignal): Promise<SpoilageForecastEnvelope> {
  const response = await apiClient.get<ApiResponse<SpoilageForecastEnvelope>>(forecastUrl, { signal });
  return response.data.data;
}
