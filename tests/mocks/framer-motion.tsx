// Mock leve do framer-motion para testes: `motion.*` vira o elemento HTML/SVG puro,
// sem animacoes (deterministico e rapido), e `useReducedMotion` e controlavel.
import React from 'react';
import { vi } from 'vitest';
import { motionState } from './motionState';

const MOTION_ONLY_PROPS = new Set([
  'initial',
  'animate',
  'exit',
  'transition',
  'variants',
  'custom',
  'layout',
  'layoutId',
  'viewport',
  'transformTemplate',
  'whileHover',
  'whileTap',
  'whileFocus',
  'whileInView',
  'whileDrag',
  'drag',
  'dragConstraints',
  'dragElastic',
  'onAnimationStart',
  'onAnimationComplete',
  'onHoverStart',
  'onHoverEnd',
  'onDragEnd',
]);

const componentCache = new Map<string, React.ComponentType<Record<string, unknown>>>();

function createMotionComponent(tag: string) {
  const Component = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    const domProps: Record<string, unknown> = {};
    for (const key of Object.keys(props)) {
      if (!MOTION_ONLY_PROPS.has(key)) domProps[key] = props[key];
    }
    return React.createElement(tag, { ...domProps, ref });
  });
  Component.displayName = `motion.${tag}`;
  return Component as unknown as React.ComponentType<Record<string, unknown>>;
}

export const motion = new Proxy(
  {},
  {
    get(_target, tag: string) {
      let component = componentCache.get(tag);
      if (!component) {
        component = createMotionComponent(tag);
        componentCache.set(tag, component);
      }
      return component;
    },
  }
) as Record<string, React.ComponentType<Record<string, unknown>>>;

export function AnimatePresence({ children }: { children?: React.ReactNode }) {
  return React.createElement(React.Fragment, null, children);
}

export function MotionConfig({ children }: { children?: React.ReactNode }) {
  return React.createElement(React.Fragment, null, children);
}

export const useReducedMotion = () => motionState.reducedMotion;

export const useAnimationControls = () => {
  const controls = React.useRef({
    start: vi.fn(async () => undefined),
    stop: vi.fn(),
    set: vi.fn(),
  });
  return controls.current;
};
