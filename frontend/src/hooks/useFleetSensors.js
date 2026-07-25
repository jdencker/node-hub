import { useCallback, useMemo, useState } from "react";
import { getApiErrorDetail, getNodes, getNodeSensorOverview } from "../api";
import { transformSensorData } from "../domain/sensors";
import { useApiData } from "./useApiData";

/**
 * Fleet configuration plus live sensor-overview state.
 *
 * The hook owns partial-failure policy: configured nodes load concurrently,
 * one unreachable node is isolated, and unconfigured nodes are never polled.
 */
export const useFleetSensors = () => {
  const [sensorData, setSensorData] = useState({});
  const [unreachableNodes, setUnreachableNodes] = useState(new Set());
  const [sensorLoading, setSensorLoading] = useState(false);
  const [sensorError, setSensorError] = useState(null);

  const fetchFleet = useCallback(() => getNodes(), []);
  const {
    data: fleet,
    loading: fleetLoading,
    error: fleetError,
  } = useApiData(fetchFleet);

  const nodes = useMemo(
    () =>
      (fleet ?? [])
        .map((node) => node.name)
        .sort((left, right) => left.localeCompare(right)),
    [fleet],
  );

  const nodeAddresses = useMemo(
    () =>
      Object.fromEntries(
        (fleet ?? []).map((node) => [node.name, node.network_address]),
      ),
    [fleet],
  );

  const unconfiguredNodes = useMemo(
    () =>
      new Set(
        (fleet ?? []).filter((node) => !node.configured).map((node) => node.name),
      ),
    [fleet],
  );

  const loadNodeData = useCallback(async (nodeName) => {
    setSensorLoading(true);
    setSensorError(null);
    try {
      const data = transformSensorData(await getNodeSensorOverview(nodeName));
      setSensorData((current) => ({ ...current, [nodeName]: data }));
    } catch {
      setSensorError("Failed to load sensor data.");
    } finally {
      setSensorLoading(false);
    }
  }, []);

  const loadFleetData = useCallback(async () => {
    setSensorLoading(true);
    setSensorError(null);

    const configuredNodes = nodes.filter(
      (nodeName) => !unconfiguredNodes.has(nodeName),
    );
    const results = await Promise.allSettled(
      configuredNodes.map((nodeName) => getNodeSensorOverview(nodeName)),
    );
    const nextSensorData = {};
    const nextUnreachableNodes = new Set();

    results.forEach((result, index) => {
      const nodeName = configuredNodes[index];
      if (result.status === "fulfilled") {
        nextSensorData[nodeName] = transformSensorData(result.value);
        return;
      }

      console.error(`Error fetching sensor data for ${nodeName}:`, result.reason);
      nextSensorData[nodeName] = { phSensors: [], tempSensors: [] };
      nextUnreachableNodes.add(nodeName);
    });

    setSensorData(nextSensorData);
    setUnreachableNodes(nextUnreachableNodes);
    setSensorLoading(false);
  }, [nodes, unconfiguredNodes]);

  return {
    fleet: fleet ?? [],
    nodes,
    nodeAddresses,
    sensorData,
    unreachableNodes,
    unconfiguredNodes,
    isFirstRun: nodes.length > 0 && unconfiguredNodes.size === nodes.length,
    loading: fleetLoading || sensorLoading,
    error: fleetError
      ? getApiErrorDetail(fleetError, "Failed to load the node list.")
      : sensorError,
    loadNodeData,
    loadFleetData,
  };
};
