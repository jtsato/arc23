// Team equivalences of Change cloud. This file is optional, and as it is, it changes nothing.
//
// The two tables are in src/clouds/equivalences.js. Write here only the lines to change: the name of the concept or of the
// generic type, the cloud (aws, azure or gcp) and a type of that cloud. A wrong line warns and is ignored.
// In a concept, null says that the cloud has no type for it: the box gets a cloud-agnostic type, with the old product in its
// technology. A change that does not come back as the same type is listed as approximate.

const CLOUDS = {
  // What a type of a cloud becomes in the others
  concepts: {
    // 'relational-database': { aws: 'aurora' },
    // 'topic': { azure: 'eventgrid' },
  },

  // What a generic type becomes in each cloud
  generic: {
    // service: { gcp: 'gke' },
    // nosql: { gcp: 'bigtable' },
  },
};

if (typeof module !== 'undefined') module.exports = CLOUDS;
