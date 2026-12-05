import { apiClient } from './apiClient'
import type { ApiResponse } from '@/types/api'
export type MapPlace = { displayName: string; latitude: number; longitude: number }
export type MapSuggestion = { displayName: string; referenceId: string }
export type MapConfiguration = { provider: 'VIETMAP'; enabled: boolean; styleUrl: string | null; message: string | null }
export async function searchMapPlaces(query: string, signal: AbortSignal) {
  return (await apiClient.get<ApiResponse<MapSuggestion[]>>('/maps/places', { params: { query }, signal })).data.data
}
export async function resolveMapPlace(referenceId: string, signal: AbortSignal) {
  return (await apiClient.get<ApiResponse<MapPlace[]>>('/maps/place', { params: { referenceId }, signal })).data.data
}
export async function reverseMapPlace(latitude: number, longitude: number, signal: AbortSignal) {
  return (await apiClient.get<ApiResponse<MapPlace[]>>('/maps/reverse', { params: { latitude, longitude }, signal })).data.data
}
export async function mapConfig(signal: AbortSignal) {
  return (await apiClient.get<ApiResponse<MapConfiguration>>('/maps/config', { signal })).data.data
}
