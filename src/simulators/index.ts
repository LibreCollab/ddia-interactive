import React from 'react';
import {
  Ch01TailLatencySim,
  Ch02ScalabilitySim,
  Ch03DataModelsSim,
  Ch04StorageEngineSim,
  Ch05EncodingSim,
} from './Part1Simulators';
import {
  Ch06ReplicationSim,
  Ch07PartitioningSim,
  Ch08TransactionsSim,
  Ch09DistributedTroubleSim,
  Ch10ConsensusRaftSim,
} from './Part2Simulators';
import {
  Ch11BatchSim,
  Ch12StreamSim,
  Ch13DerivedDataSim,
  Ch14EthicsPrivacySim,
} from './Part3Simulators';

export const SIMULATOR_MAP: Record<number, React.FC> = {
  1: Ch01TailLatencySim,
  2: Ch02ScalabilitySim,
  3: Ch03DataModelsSim,
  4: Ch04StorageEngineSim,
  5: Ch05EncodingSim,
  6: Ch06ReplicationSim,
  7: Ch07PartitioningSim,
  8: Ch08TransactionsSim,
  9: Ch09DistributedTroubleSim,
  10: Ch10ConsensusRaftSim,
  11: Ch11BatchSim,
  12: Ch12StreamSim,
  13: Ch13DerivedDataSim,
  14: Ch14EthicsPrivacySim,
};
