import React from "react";
import { FormControlLabel, Switch, Stack } from "@mui/material";
import CoveCard from "../CoveCard/CoveCard";
import { SwitchDto } from "@control-cove/shared";

interface SwitchControlProps {
  switches: SwitchDto[];
  onCommand: (id: number, state: boolean) => void;
}

const SwitchControl: React.FC<SwitchControlProps> = ({
  switches,
  onCommand,
}) => {
  return (
    <CoveCard title={"Switches"}>
      <Stack direction="column" spacing={2}>
        {switches.map((sw) => {
          // A switch that has not reported yet has an unknown state, not "off": show
          // that, but keep it clickable so a command can still be sent.
          const unknown = sw.state === undefined;
          return (
            <FormControlLabel
              control={
                <Switch
                  checked={sw.state ?? false}
                  onChange={(event) => onCommand(sw.id, event.target.checked)}
                  name={`Switch ${sw.id}`}
                  sx={unknown ? { opacity: 0.5 } : undefined}
                />
              }
              label={unknown ? `${sw.name} – unknown` : sw.name}
              key={sw.id}
            />
          );
        })}
      </Stack>
    </CoveCard>
  );
};

export default SwitchControl;
