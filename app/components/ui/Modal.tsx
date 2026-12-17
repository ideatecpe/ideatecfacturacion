import React, { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../utils/cn';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Úsalo cuando este modal puede abrirse encima de otro Modal, para que su propio
   * fondo (mismo bg-black/20 backdrop-blur-sm de siempre) quede por encima del modal padre. */
  elevated?: boolean;
}

// Dentro de una ventana flotante (p. ej. las Ventas rápidas, que usan z-index 100+ y crecen
// al traerlas al frente) el modal debe dibujarse dentro de esa ventana, como antes: si se
// manda a <body> queda debajo de la ventana y no se puede usar (cobrar, limpiar, etc.).
const ModalEnLineaContext = createContext(false);

/** Envuelve un contenedor flotante para que sus modales se dibujen dentro de él y no en <body>. */
export const ModalesEnLinea = ({ children }: { children: React.ReactNode }) => (
  <ModalEnLineaContext.Provider value={true}>{children}</ModalEnLineaContext.Provider>
);

// Pila de modales abiertos: con ESC solo debe cerrarse el que está más arriba
// (p. ej. un modal "elevated" abierto encima de otro), no todos a la vez.
const pilaModalesAbiertos: (() => void)[] = [];

export const Modal = ({ isOpen, onClose, title, children, className, elevated = false }: ModalProps) => {
  useEffect(() => {
    if (!isOpen) return;
    pilaModalesAbiertos.push(onClose);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pilaModalesAbiertos[pilaModalesAbiertos.length - 1] === onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = pilaModalesAbiertos.lastIndexOf(onClose);
      if (idx !== -1) pilaModalesAbiertos.splice(idx, 1);
    };
  }, [isOpen, onClose]);

  const enLinea = useContext(ModalEnLineaContext);
  // Solo en el cliente: en el servidor no hay document.body donde montar el portal.
  const enCliente = useSyncExternalStore(suscripcionVacia, () => true, () => false);

  const contenido = (
    <AnimatePresence>
      {isOpen && (
        <>
  <motion.div
  initial={{ opacity: 0 }}
  animate={{ opacity: 1 }}
  exit={{ opacity: 0 }}
  onClick={onClose}
  className={elevated
    ? "fixed top-0 left-0 w-screen h-screen bg-black/20 backdrop-blur-sm z-150"
    : "fixed top-0 left-0 w-screen h-screen bg-black/20 backdrop-blur-sm z-60"}
/>
          <div className={elevated
            ? "fixed inset-0 flex items-center justify-center pointer-events-none z-160 p-4"
            : "fixed inset-0 flex items-center justify-center pointer-events-none z-70 p-4"}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={cn(
                "bg-white rounded-2xl shadow-2xl pointer-events-auto w-full max-w-3xl overflow-hidden flex flex-col",
                className
              )}
            >
              <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <h3 className="font-bold text-gray-900">{title}</h3>
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto max-h-[80vh] custom-scrollbar">
                {children}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );

  if (enLinea) return contenido;
  if (!enCliente) return null;
  // Fuera de ventanas flotantes se monta en <body> (portal) y no dentro de la página: si el
  // modal queda como hijo de un contenedor con space-y-*, el margen extra hacía aparecer la
  // barra de scroll y la tabla del fondo se reacomodaba al abrir/cerrar.
  return createPortal(contenido, document.body);
};

const suscripcionVacia = () => () => {};
