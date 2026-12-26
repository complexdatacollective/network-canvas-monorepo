# networkQuery [![Build Status](https://travis-ci.org/codaco/networkQuery.svg?branch=master)](https://travis-ci.org/codaco/networkQuery)

utility for querying against a network

## Methods

### `createInterviewReads({ network, codebook, today, interviewValues })`

Returns what rules can read of an interview: its whole network, its codebook,
today's date (`YYYY-MM-DD`), and its own values. `interviewValues` is
`{ interviewId, protocolName, interviewLanguage }`. Leave out a value that is
not known, and rules then treat it as missing. Create the object again when
anything in it changes. The other methods take `reads`, which is `{ interview, functions }`:
this object, and the functions of the stage that contains the rules.

### `getQuery(query)(reads)`

Query an interview, and return a boolean depending on whether the query matches.

A query can be comprised of multiple rules, joined by an operator.

### `filter(query, reads)(network)`

Filter a network by one or more queries, returning a network. Queries
are joined by an operator which determines if the network is filtered
cumulatively (AND) or if any query can match each entity (OR).

### `filteredNetwork(network, query, reads)`

The same, for a filter that may be absent: without one it returns `network`
itself.
