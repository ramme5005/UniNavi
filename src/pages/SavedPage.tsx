import { Bookmark, Car, ChevronRight, Clock, LogIn, Trash2 } from 'lucide-react'
import type { RecentPlace, SavedPlace } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import type { useUserPlaces } from '../auth/useUserPlaces'
import { Thumb } from './ExplorePage'

type Props = {
  places: ReturnType<typeof useUserPlaces>
  photoFor: (p: SavedPlace | RecentPlace) => string | null
  onOpen: (p: SavedPlace | RecentPlace) => void
  onLogin: () => void
}

export default function SavedPage({ places, photoFor, onOpen, onLogin }: Props) {
  const { user, enabled } = useAuth()

  if (!enabled) return <div className="page"><h2 className="page-title">Saved</h2><p className="notice">Accounts aren’t configured (missing Supabase settings in .env.local).</p></div>

  if (!user) {
    return (
      <div className="page">
        <h2 className="page-title">Saved</h2>
        <div className="empty-card">
          <Bookmark size={36} />
          <h3>Save your favourite places</h3>
          <p>Log in to bookmark buildings and parking lots and see where you’ve recently navigated — on any device.</p>
          <button className="btn primary" onClick={onLogin}><LogIn size={16} /> Log in or sign up</button>
        </div>
      </div>
    )
  }

  const row = (p: SavedPlace | RecentPlace, trailing: React.ReactNode) => (
    <li key={`${p.kind}-${p.ref}`}>
      <div className="row">
        <button className="row-main" onClick={() => onOpen(p)}>
          {p.kind === 'lot' ? <span className="thumb placeholder"><Car size={22} /></span> : <Thumb src={photoFor(p)} alt="" />}
          <span className="row-text">
            <strong>{p.name}</strong>
            <small>{p.kind === 'lot' ? 'Parking' : 'Building'}</small>
          </span>
          <ChevronRight size={18} className="chev" />
        </button>
        {trailing}
      </div>
    </li>
  )

  return (
    <div className="page">
      <h2 className="page-title">Saved</h2>
      <section>
        <h3 className="section-title"><Bookmark size={16} /> Saved places <span className="muted">({places.saved.length})</span></h3>
        {places.saved.length === 0 && <p className="muted">Tap the bookmark on any building or lot to save it here.</p>}
        <ul className="list">
          {places.saved.map((p) =>
            row(p, (
              <button className="icon-btn" aria-label={`Remove ${p.name}`} onClick={() => places.toggleSave({ kind: p.kind, ref: p.ref, name: p.name })}>
                <Trash2 size={18} />
              </button>
            )),
          )}
        </ul>
      </section>
      <section>
        <div className="section-head">
          <h3 className="section-title"><Clock size={16} /> Recent destinations</h3>
          {places.recents.length > 0 && <button className="link" onClick={places.clearRecents}>Clear</button>}
        </div>
        {places.recents.length === 0 && <p className="muted">Places you get directions to will show up here.</p>}
        <ul className="list">{places.recents.map((p) => row(p, null))}</ul>
      </section>
    </div>
  )
}
