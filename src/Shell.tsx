import { BookOpen, Bookmark, Car, Compass, GraduationCap, Home, Map as MapIcon, User, Utensils } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Category } from './CampusMap'

export type Tab = 'map' | 'explore' | 'saved' | 'profile'
export type CategoryKey = Category | 'parking'

export const CATEGORIES: { key: CategoryKey; label: string; Icon: typeof BookOpen }[] = [
  { key: 'library', label: 'Library', Icon: BookOpen },
  { key: 'academic', label: 'Academic', Icon: GraduationCap },
  { key: 'dining', label: 'Dining', Icon: Utensils },
  { key: 'housing', label: 'Housing', Icon: Home },
  { key: 'parking', label: 'Parking', Icon: Car },
]

type HeaderProps = { children: ReactNode; userInitials: string | null; onProfile: () => void }

/** Navy header with the app name, an account button and the search box. */
export function Header({ children, userInitials, onProfile }: HeaderProps) {
  return (
    <header className="app-header">
      <div className="brand-row">
        <div className="brand">
          <span className="logo" aria-hidden>U</span>
          <div>
            <h1>UniNav</h1>
            <p>University of Memphis · explore your campus</p>
          </div>
        </div>
        <button className="avatar-btn" onClick={onProfile} aria-label={userInitials ? 'Your profile' : 'Log in'}>
          {userInitials ? <span className="avatar">{userInitials}</span> : <User size={20} />}
        </button>
      </div>
      {children}
    </header>
  )
}

type CategoryProps = { active: CategoryKey | null; onChange: (c: CategoryKey | null) => void }

export function Categories({ active, onChange }: CategoryProps) {
  return (
    <nav className="categories" aria-label="Explore categories">
      {CATEGORIES.map(({ key, label, Icon }) => (
        <button
          key={key}
          className={`cat cat-${key} ${active === key ? 'on' : ''}`}
          aria-pressed={active === key}
          onClick={() => onChange(active === key ? null : key)}
        >
          <Icon size={20} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}

const TABS: { key: Tab; label: string; Icon: typeof MapIcon }[] = [
  { key: 'map', label: 'Map', Icon: MapIcon },
  { key: 'explore', label: 'Explore', Icon: Compass },
  { key: 'saved', label: 'Saved', Icon: Bookmark },
  { key: 'profile', label: 'Profile', Icon: User },
]

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(({ key, label, Icon }) => (
        <button key={key} className={tab === key ? 'on' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => onChange(key)}>
          <Icon size={22} strokeWidth={tab === key ? 2.4 : 1.8} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
