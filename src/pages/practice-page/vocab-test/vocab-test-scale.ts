/**
 * Shape of the vocabulary size test as the server builds it (SPEC 6.15): the 20 000 most
 * frequent words in 20 bands of 1 000 frequency ranks, three words asked per band. Used for the
 * explanation on the overview and the rank labels of the result chart.
 */
export const VOCAB_TEST_BAND_COUNT = 20;
export const VOCAB_TEST_BAND_SIZE = 1000;
export const VOCAB_TEST_WORDS_PER_BAND = 3;

/** First and last frequency rank of a band; bands are numbered from 1. */
export function bandRanks(band: number): { from: number; to: number } {
  return { from: (band - 1) * VOCAB_TEST_BAND_SIZE + 1, to: band * VOCAB_TEST_BAND_SIZE };
}
