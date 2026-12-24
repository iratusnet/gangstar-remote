import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Cliente, DevicePanelAction } from '@/types/dashboard';
import { useTranslation } from '../../utils/i18n';
import {
  Monitor,
  VolumeX,
  MousePointer2,
  Square,
  Eye,
  Camera,
  Mic,
  Smartphone,
  Keyboard,
  Lock,
  MessageSquare,
  Users,
  AppWindow,
  PlugZap,
  Pencil,
  Trash2,
  MapPin,
  Syringe,
  Radio,
  SendHorizontal,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';

interface ContextMenuProps {
  visible: boolean;
  x: number;
  y: number;
  cliente: Cliente | null;
  onClose: () => void;
  onRename?: (cliente: Cliente) => void;
  onDelete?: (cliente: Cliente) => void;
}

interface MenuItem {
  id: string;
  label: string;
  Icon: LucideIcon;
  panel?: DevicePanelAction;
  disabled?: boolean;
  hint?: string;
}

interface MenuSection {
  title: string;
  Icon: LucideIcon;
  items: MenuItem[];
}

export default function ContextMenu({ visible, x, y, cliente, onClose, onRename, onDelete }: ContextMenuProps) {
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  const [openSection, setOpenSection] = useState<string | null>(null);

  const MENU_SECTIONS: MenuSection[] = [
    {
      title: t('menu.screen_section'),
      Icon: Monitor,
      items: [
        { id: 'screen', label: t('menu.screen_control'), Icon: Monitor, panel: 'screen' },
        { id: 'silent', label: t('menu.silent_vnc'), Icon: VolumeX, panel: 'silent' },
        { id: 'touchVisualizer', label: t('menu.touch_vis'), Icon: MousePointer2, panel: 'touchVisualizer' },
        { id: 'blackScreen', label: t('menu.black_screen'), Icon: Square, panel: 'blackScreen' },
        { id: 'screenReader', label: t('menu.screen_reader'), Icon: Eye, panel: 'screenReader' },
      ],
    },
    {
      title: t('menu.media_section'),
      Icon: Camera,
      items: [
        { id: 'camera', label: t('menu.camera'), Icon: Camera, panel: 'camera' },
        { id: 'mic', label: t('menu.mic'), Icon: Mic, panel: 'mic' },
      ],
    },
    {
      title: t('menu.data_section'),
      Icon: Smartphone,
      items: [
        { id: 'apps', label: t('menu.apps'), Icon: Smartphone, panel: 'apps' },
        { id: 'keylogger', label: t('menu.keylogger'), Icon: Keyboard, panel: 'keylogger' },
        { id: 'lockscreen', label: t('menu.lockscreen'), Icon: Lock, panel: 'lockscreen' },
        { id: 'sms', label: t('menu.sms'), Icon: MessageSquare, panel: 'sms' },
        { id: 'contacts', label: t('menu.contacts'), Icon: Users, panel: 'contacts' },
      ],
    },
    {
      title: t('menu.layout_section'),
      Icon: AppWindow,
      items: [
        { id: 'floating', label: t('menu.floating'), Icon: AppWindow, panel: 'floating' },
      ],
    },
    {
      title: t('menu.device_section'),
      Icon: PlugZap,
      items: [
        { id: 'reconnect', label: t('menu.restart_conn'), Icon: PlugZap },
        { id: 'rename', label: t('menu.rename'), Icon: Pencil },
        { id: 'delete', label: t('menu.delete_offline'), Icon: Trash2 },
      ],
    },
    {
      title: t('menu.soon_section'),
      Icon: Radio,
      items: [
        { id: 'gps', label: t('menu.gps'), Icon: MapPin, disabled: true, hint: t('sidebar.soon') },
        { id: 'injection', label: t('menu.injection'), Icon: Syringe, panel: 'injection' },
        { id: 'broadcast', label: 'Broadcast', Icon: Radio, disabled: true, hint: t('sidebar.soon') },
        { id: 'exfil', label: 'Exfil', Icon: SendHorizontal, disabled: true, hint: t('sidebar.soon') },
      ],
    },
  ];

  useEffect(() => {
    setOpenSection(null);
  }, [visible, cliente?.deviceId]);

  useEffect(() => {
    if (!visible || !menuRef.current) return;

    const rect = menuRef.current.getBoundingClientRect();
    const maxX = window.innerWidth - rect.width - 8;
    const maxY = window.innerHeight - rect.height - 8;
    if (rect.right > window.innerWidth) {
      menuRef.current.style.left = `${Math.max(8, maxX)}px`;
    }
    if (rect.bottom > window.innerHeight) {
      menuRef.current.style.top = `${Math.max(8, maxY)}px`;
    }
  }, [visible, x, y]);

  if (!visible || !cliente) return null;

  const isOnline = cliente.status === 'online';
  // Submenu abre pra fora (direita); perto da borda direita, vira pra esquerda.
  const flipSubmenu = x > window.innerWidth - 520;

  const handleAction = (item: MenuItem) => {
    const itemDisabled = item.disabled || (!!item.panel && !isOnline) || (item.id === 'delete' && isOnline);
    if (itemDisabled) return;

    if (item.id === 'rename') {
      if (onRename) onRename(cliente);
      onClose();
      return;
    }

    if (item.id === 'reconnect') {
      if (isOnline) {
        const token = localStorage.getItem('token');
        fetch(`/api/devices/${cliente.deviceId}/command`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ action: 'RECONNECT_CONNECTION' })
        }).catch(err => console.error('Erro ao reiniciar conexão:', err));
      }
      onClose();
      return;
    }

    if (item.id === 'delete') {
      if (onDelete) onDelete(cliente);
      onClose();
      return;
    }

    if (!item.panel) return;
    navigate(`/device/${cliente.deviceId}`, { state: { openPanel: item.panel } });
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-[100]" onClick={onClose} onContextMenu={(e) => e.preventDefault()} />
      {/* Árvore: categorias à esquerda, submenu expande pra fora no hover.
          Padrão do front: elemento #151419 sobre preto, raio 20px, Inter, ícones Lucide neutros. */}
      <div
        ref={menuRef}
        className="fixed z-[101] min-w-[210px] max-w-[240px] bg-[#151419] border border-white/10 rounded-[20px] py-1 text-sm font-sans"
        style={{ left: x, top: y }}
        onClick={(e) => e.stopPropagation()}
        onMouseLeave={() => setOpenSection(null)}
      >
        <div className="px-3 py-2.5 border-b border-white/10">
          <p className="text-white font-semibold truncate">{cliente.modelName || cliente.tag}</p>
          <p className="text-[#8a8a8a] font-mono text-xs truncate">{cliente.ip}</p>
          {!isOnline && (
            <p className="text-red-400 text-[10px] mt-1">Dispositivo offline</p>
          )}
        </div>

        {MENU_SECTIONS.map((section) => {
          const isOpen = openSection === section.title;
          const SectionIcon = section.Icon;
          return (
            <div
              key={section.title}
              className="relative"
              onMouseEnter={() => setOpenSection(section.title)}
              onFocus={() => setOpenSection(section.title)}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                className={`w-full text-left px-3 py-2 flex items-center gap-2.5 transition-colors cursor-pointer ${
                  isOpen ? 'bg-white/[0.06] text-white' : 'text-[#e3e3e3] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <SectionIcon className="w-4 h-4 flex-shrink-0 text-[#dcdcdc]" strokeWidth={1.8} />
                <span className="flex-1 truncate">{section.title}</span>
                <ChevronRight
                  className={`w-4 h-4 flex-shrink-0 text-[#8a8a8a] transition-transform ${isOpen ? (flipSubmenu ? '-rotate-180' : 'rotate-180') : ''}`}
                />
              </button>

              {isOpen && (
                <div
                  className={`absolute top-0 z-[102] min-w-[220px] bg-[#151419] border border-white/10 rounded-[20px] p-1 shadow-2xl shadow-black/50 ${
                    flipSubmenu ? 'right-full mr-1' : 'left-full ml-1'
                  }`}
                >
                  {section.items.map((item) => {
                    const itemDisabled = item.disabled || (!!item.panel && !isOnline) || (item.id === 'delete' && isOnline);
                    const ItemIcon = item.Icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={itemDisabled}
                        title={item.hint ?? (itemDisabled && !isOnline ? 'Dispositivo offline' : undefined)}
                        onClick={() => handleAction(item)}
                        className={`w-full text-left px-3 py-1.5 flex items-center gap-2.5 transition-colors ${
                          itemDisabled
                            ? 'text-[#6b6b74] cursor-not-allowed opacity-50'
                            : 'text-[#e3e3e3] hover:bg-white/[0.06] hover:text-white cursor-pointer'
                        }`}
                      >
                        <ItemIcon className="w-4 h-4 flex-shrink-0 text-[#dcdcdc]" strokeWidth={1.8} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
