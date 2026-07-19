import React, { useState, useRef, useEffect } from 'react';
import { Menu } from 'lucide-react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import { Badge } from '../shared/UI';
import { OfflineStatusBadge } from '../shared/OfflineStatusBadge';
import { NotificationBell } from '../hr/NotificationBell';

const ROLE_COLORS: Record<string,string> = {admin:'blue',senior_estimator:'teal',estimator:'teal',procurement:'purple',hse:'green',viewer:'gray'};

export const Header: React.FC<{ onOpenSearch?: () => void; onOpenMenu?: () => void }> = ({ onOpenSearch, onOpenMenu }) => {
  const { currentUser, users, roles, login, logout, can, project, saveProjectToLibrary, takeSnapshot } = useStore();
  const { fmt, currencyConfig, setSettingsOpen, settingsOpen } = useApp();
  const [userMenuOpen,setUserMenuOpen]=useState(false);
  const [snapshotLabel,setSnapshotLabel]=useState('');
  const [showSnapInput,setShowSnapInput]=useState(false);
  const menuRef=useRef<HTMLDivElement>(null);

  useEffect(()=>{
    const h=(e:MouseEvent)=>{if(menuRef.current&&!menuRef.current.contains(e.target as Node))setUserMenuOpen(false);};
    document.addEventListener('mousedown',h);
    return()=>document.removeEventListener('mousedown',h);
  },[]);

  const role=currentUser?roles[currentUser.roleId]:null;
  const handleSnapshot=()=>{if(!snapshotLabel.trim())return;takeSnapshot(snapshotLabel.trim());setSnapshotLabel('');setShowSnapInput(false);};

  return (
    <header className="bg-navy-900 border-b border-navy-800 flex items-center justify-between px-3 h-13 flex-shrink-0 z-30 h-12">
      {/* Logo */}
      <div className="flex items-center gap-2.5">
        {onOpenMenu && (
          <button onClick={onOpenMenu} className="sm:hidden -ml-1 p-1.5 text-navy-200 hover:text-white hover:bg-white/10 rounded-lg" aria-label="Open menu">
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden bg-white">
          <img src="/logo-icon.png" alt="Scopgard" className="w-full h-full object-contain"/>
        </div>
        <div className="hidden sm:block">
          <p className="text-white text-sm font-bold leading-none">Scopgard</p>
          <p className="text-navy-400 text-xs leading-none">EPC <span className="text-teal-400">v1.0</span></p>
        </div>
      </div>

      {/* Project name */}
      <div className="flex-1 px-4 hidden md:flex items-center justify-center">
        <div className="text-center">
          <p className="text-white text-sm font-medium truncate max-w-xs">{project.meta.name}</p>
          <p className="text-navy-400 text-xs">{project.meta.projectNumber} · {project.meta.clientName}</p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide max-w-full">
        {/* Storage/offline status — visible on all screen sizes; this is the
            #1 reassurance a field user on a spotty connection needs. */}
        <OfflineStatusBadge />

        {/* Currency display */}
        <div className="hidden sm:flex items-center gap-1 bg-navy-800 px-2 py-1 rounded-lg">
          <span className="text-teal-400 text-xs font-bold">{currencyConfig.symbol}</span>
          <span className="text-navy-300 text-xs">{currencyConfig.code}</span>
        </div>

        {/* Global Search */}
        <button
          onClick={onOpenSearch}
          title="Search (Ctrl/Cmd+K)"
          className="flex items-center gap-1.5 text-navy-300 hover:text-white hover:bg-navy-800 px-2 py-1.5 rounded-lg text-xs transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden lg:inline text-[9px] bg-navy-800 border border-navy-700 rounded px-1 py-0.5 text-navy-400">⌘K</kbd>
        </button>

        {/* Notifications */}
        <NotificationBell />

        {/* Settings */}
        <button
          onClick={()=>setSettingsOpen(!settingsOpen)}
          title="Global settings"
          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs transition-colors ${settingsOpen?'bg-teal-600 text-white':'text-navy-300 hover:text-white hover:bg-navy-800'}`}
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
          <span className="hidden sm:inline">Setup</span>
        </button>

        {/* Snapshot */}
        {can('manageSnapshots')&&(
          showSnapInput?(
            <div className="flex items-center gap-1">
              <input autoFocus value={snapshotLabel} onChange={e=>setSnapshotLabel(e.target.value)}
                onKeyDown={e=>{if(e.key==='Enter')handleSnapshot();if(e.key==='Escape')setShowSnapInput(false);}}
                placeholder="Snapshot label…"
                className="text-xs bg-navy-800 border border-navy-600 text-white rounded-lg px-2 py-1.5 w-36 focus:outline-none focus:ring-1 focus:ring-teal-500 placeholder-navy-400"/>
              <button onClick={handleSnapshot} className="text-teal-400 hover:text-teal-300 p-1"><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/></svg></button>
              <button onClick={()=>setShowSnapInput(false)} className="text-navy-400 hover:text-white p-1"><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg></button>
            </div>
          ):(
            <button onClick={()=>setShowSnapInput(true)} title="Save snapshot (Ctrl+S)"
              className="flex items-center gap-1.5 text-navy-300 hover:text-white hover:bg-navy-800 px-2 py-1.5 rounded-lg text-xs transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>
              <span className="hidden sm:inline">Snapshot</span>
            </button>
          )
        )}

        {/* User switcher */}
        <div className="relative" ref={menuRef}>
          <button onClick={()=>setUserMenuOpen(v=>!v)}
            className="flex items-center gap-1.5 bg-navy-800 hover:bg-navy-700 px-2 py-1.5 rounded-xl transition-colors">
            <div className="w-5 h-5 rounded-md bg-teal-500 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">{currentUser?.avatar??'?'}</div>
            <div className="hidden sm:block text-left">
              <p className="text-white text-xs font-medium leading-none">{role?.label ?? 'User'}</p>
            </div>
            <svg className={`w-3 h-3 text-navy-400 transition-transform ${userMenuOpen?'rotate-180':''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/></svg>
          </button>

          {userMenuOpen&&(
            <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-xl shadow-xl border border-gray-100 py-1 z-50">
              <div className="px-3 py-2 border-b border-gray-100">
                {role&&<Badge color={ROLE_COLORS[currentUser?.roleId??'']??'gray'}>{role.label}</Badge>}
              </div>
              <div className="py-1 border-b border-gray-100">
                <p className="px-3 py-1 text-xs font-semibold text-gray-400 uppercase tracking-wider">Switch Role</p>
                {users.filter(u=>u.isActive&&u.id!==currentUser?.id).map(u=>(
                  <button key={u.id} onClick={()=>{login(u.id);setUserMenuOpen(false);}}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-50 transition-colors">
                    <div className="w-5 h-5 rounded-md bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-600">{roles[u.roleId]?.label?.charAt(0)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-gray-700 truncate">{roles[u.roleId]?.label}</p>
                    </div>
                  </button>
                ))}
              </div>
              <button onClick={()=>{logout();setUserMenuOpen(false);}}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-red-600 hover:bg-red-50 text-xs font-medium transition-colors">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
