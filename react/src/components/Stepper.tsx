'use client';
import { forwardRef } from 'react';
const hidden: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};
export interface StepperProps extends React.OlHTMLAttributes<HTMLOListElement> {
  /** Step labels. */ steps: readonly React.ReactNode[];
  /** Zero-based current step. */ currentStep: number;
  /** Accessible state labels. */ stateLabels?: { done: string; active: string; upcoming: string };
}
export const Stepper = forwardRef<HTMLOListElement, StepperProps>(function Stepper(
  {
    steps,
    currentStep,
    stateLabels = { done: 'Completed', active: 'Current', upcoming: 'Upcoming' },
    className,
    style,
    ...props
  },
  ref,
) {
  const current = steps.length
    ? Math.min(steps.length - 1, Math.max(0, Number.isFinite(currentStep) ? Math.floor(currentStep) : 0))
    : -1;
  return (
    <ol
      {...props}
      ref={ref}
      className={['ris-stepper', className].filter(Boolean).join(' ')}
      style={{ listStyle: 'none', padding: 0, ...style }}
    >
      {steps.map((step, index) => {
        const state = index < current ? 'done' : index === current ? 'active' : 'upcoming';
        return (
          <li
            key={index}
            className="ris-step"
            data-state={state}
            aria-current={state === 'active' ? 'step' : undefined}
          >
            <span className="bar" aria-hidden="true" />
            <span className="name" data-n={String(index + 1).padStart(2, '0')}>
              {step}
            </span>
            <span style={hidden}> {stateLabels[state]}</span>
          </li>
        );
      })}
    </ol>
  );
});
