import { useEffect, useRef, useState, type FormEvent } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '@vietmap/vietmap-gl-js/dist/vietmap-gl.css'
import '@vietmap/vietmap-gl-leaflet'
import './delivery-address-map.css'
import { LocateFixed, MapPin, Search, X } from 'lucide-react'
import { mapConfig, resolveMapPlace, reverseMapPlace, searchMapPlaces, type MapSuggestion } from '@/services/mapService'
import { getAuthErrorMessage } from '@/services/authService'
import { VIETNAM_MAP_BOUNDS, VIETNAM_MAP_CENTER, withinVietnamMap } from '@/utils/vietnamMap'

export default function DeliveryAddressMap({ address, onChoose, onCancel }: {
  address: string; onChoose: (value: string) => void; onCancel: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null), marker = useRef<L.Marker | null>(null)
  const pending = useRef<AbortController | null>(null), sequence = useRef(0), alive = useRef(false)
  const [query, setQuery] = useState(''), [draft, setDraft] = useState(address)
  const [results, setResults] = useState<MapSuggestion[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [available, setAvailable] = useState(false)
  const cancel = () => { dialog.current?.close(); onCancel() }
  const pickRef = useRef<(lat: number, lon: number, label?: string) => void>(() => {})
  const begin = () => { pending.current?.abort(); const controller = new AbortController(); pending.current = controller; return { controller, stamp: ++sequence.current } }
  async function pick(lat: number, lon: number, label?: string) {
    if (!available) return
    if (!withinVietnamMap(lat, lon)) {
      pending.current?.abort(); sequence.current++; setBusy(false)
      setError('Chỉ hỗ trợ chọn địa chỉ tại Việt Nam. Vui lòng tìm hoặc chọn một địa điểm trong Việt Nam.')
      return
    }
    const { controller, stamp } = begin(); setError(''); setResults([]); setDraft(label ?? '')
    const position: L.LatLngExpression = [lat, lon]
    marker.current?.remove()
    if (map.current) {
      marker.current = L.marker(position, { icon: L.divIcon({ className: 'saw-map-pin', html: '<span></span>', iconSize: [28, 28], iconAnchor: [14, 14] }) }).addTo(map.current)
      map.current.setView(position, Math.max(16, map.current.getZoom()))
    }
    if (label) { setBusy(false); return }
    setBusy(true)
    try {
      const places = await reverseMapPlace(lat, lon, controller.signal)
      if (!controller.signal.aborted && stamp === sequence.current) {
        const place = places[0]
        setDraft(place?.displayName ?? '')
        if (place) {
          marker.current?.setLatLng([place.latitude, place.longitude])
          map.current?.panTo([place.latitude, place.longitude], { animate: false })
        } else {
          marker.current?.remove(); marker.current = null
          setError('Chưa tìm thấy địa chỉ Việt Nam tại điểm này. Vui lòng chọn điểm khác trong Việt Nam.')
        }
      }
    } catch (cause) { if (!controller.signal.aborted && stamp === sequence.current) setError(getAuthErrorMessage(cause, 'Chưa lấy được địa chỉ. Bạn có thể nhập địa chỉ trực tiếp.')) }
    finally { if (!controller.signal.aborted && stamp === sequence.current) setBusy(false) }
  }
  pickRef.current = (lat, lon, label) => { void pick(lat, lon, label) }
  async function chooseSuggestion(suggestion: MapSuggestion) {
    const { controller, stamp } = begin(); setBusy(true); setError('')
    try {
      const places = await resolveMapPlace(suggestion.referenceId, controller.signal)
      if (!controller.signal.aborted && stamp === sequence.current) {
        const place = places[0]
        if (place) await pick(place.latitude, place.longitude, place.displayName)
        else setError('Chưa tìm thấy địa chỉ Việt Nam cho địa điểm này. Vui lòng chọn địa điểm khác.')
      }
    } catch (cause) { if (!controller.signal.aborted && stamp === sequence.current) setError(getAuthErrorMessage(cause, 'Chưa lấy được địa điểm. Vui lòng thử lại.')) }
    finally { if (!controller.signal.aborted && stamp === sequence.current) setBusy(false) }
  }
  useEffect(() => {
    alive.current = true; dialog.current?.showModal()
    const controller = new AbortController()
    const bounds = L.latLngBounds(VIETNAM_MAP_BOUNDS)
    const view = L.map(canvas.current!, { scrollWheelZoom: true, minZoom: 7, maxZoom: 19,
      maxBounds: bounds, maxBoundsViscosity: 1, worldCopyJump: false }).setView(VIETNAM_MAP_CENTER, 8); map.current = view
    view.on('click', event => pickRef.current(event.latlng.lat, event.latlng.lng))
    void mapConfig(controller.signal).then(config => {
      if (controller.signal.aborted) return
      if (!config.enabled || !config.styleUrl) { setError(config.message || 'Bản đồ VIETMAP chưa được cấu hình. Bạn có thể nhập địa chỉ trực tiếp.'); return }
      const source = new URL(config.styleUrl)
      if (config.provider !== 'VIETMAP' || source.protocol !== 'https:' || source.hostname !== 'maps.vietmap.vn') throw new Error('Invalid map provider')
      const layer = L.vietmapGL({ style: config.styleUrl }).addTo(view)
      layer.getVietmapMap().on('error', () => { if (!controller.signal.aborted) setError('Chưa tải được lớp bản đồ VIETMAP. Bạn vẫn có thể tìm địa điểm hoặc nhập địa chỉ trực tiếp.') })
      view.attributionControl.addAttribution('&copy; <a href="https://vietmap.vn" target="_blank" rel="noopener noreferrer">VIETMAP</a>')
      setAvailable(true)
    }).catch(() => { if (!controller.signal.aborted) setError('Chưa tải được bản đồ VIETMAP. Bạn có thể nhập địa chỉ trực tiếp.') })
    const limitView = () => { view.setMinZoom(Math.max(7, view.getBoundsZoom(bounds, true))); view.panInsideBounds(bounds, { animate: false }) }
    view.on('resize', limitView)
    const timer = window.setTimeout(() => { view.invalidateSize(); limitView() }, 0)
    return () => { alive.current = false; controller.abort(); pending.current?.abort(); window.clearTimeout(timer); view.remove(); map.current = null; marker.current = null }
  }, [])
  async function search(event: FormEvent) {
    event.preventDefault(); if (!available) return
    if (query.trim().length < 3) { setError('Nhập ít nhất 3 ký tự để tìm địa điểm.'); return }
    const { controller, stamp } = begin(); setBusy(true); setError(''); setResults([])
    try {
      const places = await searchMapPlaces(query.trim(), controller.signal)
      if (!controller.signal.aborted && stamp === sequence.current) {
        setResults(places)
        if (!places.length) setError('Không tìm thấy địa điểm tại Việt Nam. Thử tên đường, phường/xã hoặc chọn trên bản đồ.')
      }
    } catch (cause) { if (!controller.signal.aborted) setError(getAuthErrorMessage(cause, 'Chưa tìm được địa điểm. Vui lòng thử lại.')) }
    finally { if (!controller.signal.aborted && stamp === sequence.current) setBusy(false) }
  }
  function locate() {
    if (!navigator.geolocation) { setError('Trình duyệt chưa hỗ trợ xác định vị trí. Bạn có thể tìm địa điểm hoặc chọn trên bản đồ.'); return }
    const { stamp } = begin(); setBusy(true); setError('')
    navigator.geolocation.getCurrentPosition(position => {
      if (alive.current && stamp === sequence.current) pickRef.current(position.coords.latitude, position.coords.longitude)
    }, () => { if (alive.current && stamp === sequence.current) { setBusy(false); setError('Không lấy được vị trí hiện tại. Hãy cho phép truy cập vị trí hoặc tìm địa điểm trên bản đồ.') } }, { timeout: 10000, maximumAge: 60000 })
  }
  return <dialog ref={dialog} className="saw-address-dialog" aria-labelledby="delivery-map-title" onCancel={event => { event.preventDefault(); cancel() }}>
    <header><div><p>THÔNG TIN GIAO HÀNG · VIỆT NAM</p><h2 id="delivery-map-title">Chọn địa chỉ trên bản đồ</h2><span>Chỉ tìm kiếm và chọn địa chỉ giao hàng trong Việt Nam.</span></div><button type="button" aria-label="Đóng bản đồ" onClick={cancel}><X /></button></header>
    <div className="saw-address-body">
      <form className="saw-address-search" onSubmit={event => void search(event)}><label><Search size={18} /><input aria-label="Tìm địa điểm giao hàng" placeholder="Tên địa điểm, đường, phường/xã..." maxLength={200} value={query} onChange={event => { setQuery(event.target.value); setResults([]); pending.current?.abort(); sequence.current++; setBusy(false) }} /></label><button type="submit" disabled={busy || !available}>Tìm địa điểm</button><button type="button" className="saw-address-locate" disabled={busy || !available} onClick={locate}><LocateFixed size={18} /> Vị trí của tôi</button></form>
      {results.length > 0 && <ul className="saw-address-results" aria-label="Địa điểm tìm thấy">{results.map((place, index) => <li key={index}><button type="button" disabled={busy} onClick={() => void chooseSuggestion(place)}><MapPin size={18} /><span>{place.displayName}</span></button></li>)}</ul>}
      <div ref={canvas} className="saw-address-canvas" aria-label="Bản đồ địa chỉ giao hàng" />
      <p className="saw-address-attribution">Bản đồ và địa chỉ © VIETMAP.</p>
      {busy && <p role="status">Đang tìm địa chỉ...</p>}{error && <p role="alert" className="saw-address-error">{error}</p>}
      <label className="saw-address-draft">Địa chỉ nhận hàng<textarea aria-label="Địa chỉ đã chọn trên bản đồ" disabled={busy} maxLength={500} rows={2} value={draft} onChange={event => setDraft(event.target.value)} /><small>Kiểm tra địa chỉ và bổ sung số nhà, tòa nhà hoặc chỉ dẫn cần thiết.</small></label>
    </div>
    <footer><button type="button" onClick={cancel}>Hủy</button><button type="button" disabled={busy || !draft.trim()} onClick={() => { dialog.current?.close(); onChoose(draft.trim()) }}><MapPin size={18} /> Dùng địa chỉ này</button></footer>
  </dialog>
}
