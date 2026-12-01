import { useCallback, useState } from "react";

import { LAYER_COUNT } from "@/features/configurator/region-selector/components/layers";

export interface WizardStepsApi {
    step: number;
    setStep: (id: number) => void;
}

/** shared step state */
export const useWizardSteps = (): WizardStepsApi => {
    const [step, setStepState] = useState(1);

    const setStep = useCallback((id: number) => {
        setStepState(Math.min(Math.max(id, 1), LAYER_COUNT));
    }, []);

    return { step, setStep };
};
