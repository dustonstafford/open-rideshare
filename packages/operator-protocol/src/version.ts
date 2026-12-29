/** Public protocol version. A client that does not send this version is refused. */
export const PROTOCOL_NAME = 'open-rideshare-operator'
export const PROTOCOL_VERSION = 1

export const DISCOVERY_PATH = '/v1/public/operator'
export const WELL_KNOWN_PATH = '/.well-known/open-rideshare-operator'
export const QUOTE_PATH = '/v1/public/quote'
export const DIRECTORY_PATH = '/v1/public/directory'
