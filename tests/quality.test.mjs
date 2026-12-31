// Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    extractQuality,
    getBaseName,
    getSeriesName,
    parseEpisode,
    isQualityVariant,
    qualityPriority,
} from "../tgcloud/lib/helper/quality.js";

test("extractQuality finds common tags", () => {
    assert.equal(extractQuality("Show.S01E01.1080p.WEB.mkv"), "1080p");
    assert.equal(extractQuality("Show 720P.mp4"), "720p");
    assert.equal(extractQuality("Movie.2160p.HDR.mkv"), "4K");
    assert.equal(extractQuality("Movie.4K.mkv"), "4K");
    assert.equal(extractQuality("Movie.HD-Rip.avi"), "HDRip");
    assert.equal(extractQuality("notes.txt"), null);
});

test("extractQuality does not match inside longer tokens", () => {
    assert.equal(extractQuality("Clip.4KB.txt"), null);
    assert.equal(extractQuality("Build1720p.zip"), null);
});

test("getBaseName strips episode, quality, year and tags", () => {
    assert.equal(getBaseName("Movie.Name.S01E01.1080p.mkv"), "Movie Name");
    assert.equal(getBaseName("[SubGroup] Show_Title (2024) 720p x265.mkv"), "Show Title");
});

test("getSeriesName drops a leading episode number", () => {
    assert.equal(getSeriesName("07 Ancient Magus 720p.mkv"), "Ancient Magus");
    assert.equal(getSeriesName("Ancient Magus E07 1080p.mkv"), "Ancient Magus");
});

test("parseEpisode reads S01E02 variants", () => {
    assert.deepEqual(parseEpisode("Show.S01-E02.mkv"), { season: 1, episode: 2 });
    assert.deepEqual(parseEpisode("Show.S12_E03.mkv"), { season: 12, episode: 3 });
    assert.deepEqual(parseEpisode("random.mkv"), { season: null, episode: null });
});

test("isQualityVariant groups same release at different qualities", () => {
    assert.equal(isQualityVariant("Show.S01E01.480p.mkv", "Show.S01E01.1080p.mkv"), true);
    assert.equal(isQualityVariant("Show.S01E01.720p.mkv", "Show.S01E02.1080p.mkv"), false);
    assert.equal(isQualityVariant("Show.720p.mkv", "Show.720p.mp4"), false);
    assert.equal(isQualityVariant("Show.720p.mkv", "Other.1080p.mkv"), false);
});

test("qualityPriority orders 360p first and unknown last", () => {
    assert.ok(qualityPriority("360p") < qualityPriority("1080p"));
    assert.equal(qualityPriority("nope"), 999);
});

import { episodeKey } from "../tgcloud/lib/helper/quality.js";
import { test as qtest } from "node:test";
import assert_q from "node:assert/strict";

qtest("episodeKey keeps the episode, movies use the base name", () => {
    assert_q.equal(episodeKey("Show.Name.S01E02.1080p.mkv"), "Show Name S01E02");
    assert_q.equal(episodeKey("Show.Name.S01E02.720p.mkv"), episodeKey("Show.Name.S01E02.1080p.mkv"));
    assert_q.notEqual(episodeKey("Show.S01E01.1080p.mkv"), episodeKey("Show.S01E02.1080p.mkv"));
    assert_q.equal(episodeKey("Movie.Name.2020.1080p.mkv"), episodeKey("Movie.Name.2020.720p.mkv"));
});
