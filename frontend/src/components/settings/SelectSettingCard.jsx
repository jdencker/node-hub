import { useId } from "react";
import {
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  useTheme,
} from "@mui/material";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import { tokens } from "../../theme";
import { CONTROL_HEIGHT, CONTROL_WIDTH } from "./controlDimensions";
import SettingsCard from "./SettingsCard";

// A single-choice setting: pick from a list, Apply enables only when the
// selection differs from what the hub is actually running.
const SelectSettingCard = ({
  title,
  description,
  selectLabel,
  choices,
  value,
  appliedValue,
  onChange,
  onApply,
}) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  // Links the label to the select so the combobox has an accessible name.
  const labelId = useId();

  return (
    <SettingsCard title={title} description={description}>
      <Box
        sx={{
          display: "flex",
          gap: 2,
          alignItems: { xs: "stretch", sm: "center" },
          flexDirection: { xs: "column", sm: "row" },
        }}
      >
        <FormControl
          variant="outlined"
          sx={{ width: { xs: "100%", sm: CONTROL_WIDTH } }}
        >
          <InputLabel id={labelId}>{selectLabel}</InputLabel>
          <Select
            labelId={labelId}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            label={selectLabel}
          >
            {choices.map((choice) => (
              <MenuItem key={choice.value} value={choice.value}>
                {choice.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button
          variant="contained"
          startIcon={<SaveOutlinedIcon />}
          disabled={value === "" || value === appliedValue}
          onClick={onApply}
          sx={{
            width: { xs: "100%", sm: CONTROL_WIDTH },
            height: CONTROL_HEIGHT,
            backgroundColor: colors.blueAccent[700],
            color: colors.grey[100],
            "&:hover": { backgroundColor: colors.selectionAccent },
          }}
        >
          Apply
        </Button>
      </Box>
    </SettingsCard>
  );
};

export default SelectSettingCard;
