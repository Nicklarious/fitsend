/* FitSend engine. Size + type decide. Complete files only. */
(function (root) {
  "use strict";

  var IMAGE_EXTS = {
    jpg: 1, jpeg: 1, png: 1, heic: 1, heif: 1, webp: 1, gif: 1, tif: 1, tiff: 1, bmp: 1
  };
  var PACKED_EXTS = {
    zip: 1, gz: 1, tgz: 1, bz2: 1, xz: 1, "7z": 1, rar: 1, dmg: 1, pkg: 1, iso: 1,
    mp4: 1, m4v: 1, mov: 1, avi: 1, webm: 1, mkv: 1,
    mp3: 1, m4a: 1, aac: 1, opus: 1, flac: 1,
    docx: 1, xlsx: 1, pptx: 1, odt: 1, ods: 1, odp: 1, pdf: 1
  };

  function extOf(name) {
    var i = name.lastIndexOf(".");
    if (i < 0) return "";
    return name.slice(i + 1).toLowerCase();
  }

  function kindOf(name) {
    var ext = extOf(name);
    if (IMAGE_EXTS[ext]) return "image";
    if (PACKED_EXTS[ext]) return "packed";
    return "zipCandidate";
  }

  function formatBytes(n) {
    if (n < 1000) return n + " B";
    if (n < 1000000) return (n / 1000).toFixed(1) + " KB";
    return (n / 1000000).toFixed(2) + " MB";
  }

  function capForHost(host, customTarget) {
    host = String(host || "").toLowerCase();
    if (host.indexOf("mail.google.com") !== -1 || host.indexOf("googlemail.com") !== -1) {
      return { name: "Gmail", advertised: 25000000, target: 19000000 };
    }
    if (
      host.indexOf("outlook.live.com") !== -1 ||
      host.indexOf("outlook.office.com") !== -1 ||
      host.indexOf("outlook.office365.com") !== -1 ||
      host.indexOf("outlook.office365.us") !== -1
    ) {
      return { name: "Outlook", advertised: 20000000, target: 18000000 };
    }
    if (host.indexOf("discord.com") !== -1) {
      return { name: "Discord", advertised: 10 * 1024 * 1024, target: 10 * 1024 * 1024 };
    }
    var target = customTarget && customTarget > 0 ? customTarget : 19000000;
    return { name: "this site", advertised: target, target: target };
  }

  function scaleKeepAspect(w, h, maxEdge) {
    var longest = Math.max(w, h);
    if (!maxEdge || longest <= maxEdge) return { w: w, h: h };
    var scale = maxEdge / longest;
    return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
  }

  function replaceExt(name, ext) {
    var i = name.lastIndexOf(".");
    var base = i < 0 ? name : name.slice(0, i);
    return base + ".fitsend." + ext;
  }

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    var c = 0xffffffff;
    for (var i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function u16(n) {
    return new Uint8Array([n & 255, (n >>> 8) & 255]);
  }
  function u32(n) {
    return new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
  }

  function concat(parts) {
    var n = 0;
    for (var i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n);
    var o = 0;
    for (var j = 0; j < parts.length; j++) {
      out.set(parts[j], o);
      o += parts[j].length;
    }
    return out;
  }

  async function deflateRaw(u8) {
    if (typeof CompressionStream === "undefined") return null;
    var stream = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function zipOne(name, bytes) {
    var crc = crc32(bytes);
    var compressed = await deflateRaw(bytes);
    var method = 8;
    var payload = compressed;
    if (!payload || payload.length >= bytes.length) {
      method = 0;
      payload = bytes;
    }
    var nameBytes = new TextEncoder().encode(name.replace(/\\/g, "/"));
    var local = concat([
      u32(0x04034b50),
      u16(20),
      u16(0x0800),
      u16(method),
      u16(0),
      u16(0),
      u32(crc),
      u32(payload.length),
      u32(bytes.length),
      u16(nameBytes.length),
      u16(0),
      nameBytes,
      payload
    ]);
    var central = concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0x0800),
      u16(method),
      u16(0),
      u16(0),
      u32(crc),
      u32(payload.length),
      u32(bytes.length),
      u16(nameBytes.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(0),
      nameBytes
    ]);
    var end = concat([
      u32(0x06054b50),
      u16(0),
      u16(0),
      u16(1),
      u16(1),
      u32(central.length),
      u32(local.length),
      u16(0)
    ]);
    var zip = concat([local, central, end]);
    if (zip.length < 22 || zip[0] !== 0x50 || zip[1] !== 0x4b) return null;
    return zip;
  }

  function blobToFile(blob, name, type) {
    return new File([blob], name, { type: type || blob.type || "application/octet-stream" });
  }

  async function isAnimatedImage(file) {
    var ext = extOf(file.name);
    var type = file.type || "";
    if (!type) {
      if (ext === "gif") type = "image/gif";
      else if (ext === "webp") type = "image/webp";
      else if (ext === "png") type = "image/png";
    }
    if (ext === "gif" && typeof ImageDecoder !== "function") return true;
    if (typeof ImageDecoder !== "function") return false;
    if (!/^image\/(gif|webp|png)$/.test(type)) return false;
    var dec;
    try {
      dec = new ImageDecoder({ data: await file.arrayBuffer(), type: type });
      await dec.tracks.ready;
      return !!(dec.tracks.selectedTrack && dec.tracks.selectedTrack.animated);
    } catch (err) {
      return ext === "gif";
    } finally {
      if (dec) dec.close();
    }
  }

  async function shrinkImage(file, cap, preferWebP) {
    if (await isAnimatedImage(file)) {
      return { action: "cannot", reason: "That picture is animated. Shrinking it would drop frames." };
    }
    if (typeof createImageBitmap !== "function") {
      return { action: "cannot", reason: "This browser cannot decode that picture." };
    }
    var bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch (err) {
      return { action: "cannot", reason: "Could not read that picture." };
    }
    var qualities = [0.85, 0.7, 0.55, 0.4];
    var edges = [0, 2048, 1600, 1280, 1024, 800, 640];
    var formats = preferWebP
      ? [
          { type: "image/webp", ext: "webp", label: "WebP" },
          { type: "image/jpeg", ext: "jpg", label: "JPEG" }
        ]
      : [{ type: "image/jpeg", ext: "jpg", label: "JPEG" }];
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      bitmap.close && bitmap.close();
      return { action: "cannot", reason: "Could not shrink that picture." };
    }
    try {
      for (var e = 0; e < edges.length; e++) {
        if (edges[e] && edges[e] >= Math.max(bitmap.width, bitmap.height)) continue;
        var size = scaleKeepAspect(bitmap.width, bitmap.height, edges[e]);
        canvas.width = size.w;
        canvas.height = size.h;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, size.w, size.h);
        ctx.drawImage(bitmap, 0, 0, size.w, size.h);
        for (var q = 0; q < qualities.length; q++) {
          for (var f = 0; f < formats.length; f++) {
            var format = formats[f];
            var blob = await new Promise(function (resolve) {
              canvas.toBlob(resolve, format.type, qualities[q]);
            });
            if (blob && blob.type === format.type && blob.size <= cap) {
              var outName = replaceExt(file.name, format.ext);
              return {
                action: "wrote",
                file: blobToFile(blob, outName, format.type),
                note: format.label + " image " + formatBytes(file.size) + " → " + formatBytes(blob.size)
              };
            }
          }
        }
      }
      return { action: "cannot", reason: "Still over the cap after shrinking that picture." };
    } finally {
      bitmap.close && bitmap.close();
    }
  }

  async function zipFile(file, cap) {
    var zipBytes;
    try {
      zipBytes = await zipOne(file.name, new Uint8Array(await file.arrayBuffer()));
    } catch (err) {
      return { action: "cannot", reason: "Could not read or zip that file. Nothing was kept." };
    }
    if (!zipBytes) return { action: "cannot", reason: "The zip did not finish. Nothing was kept." };
    if (zipBytes.length <= cap) {
      var name = replaceExt(file.name, "zip");
      var blob = new Blob([zipBytes], { type: "application/zip" });
      return {
        action: "wrote",
        file: blobToFile(blob, name, "application/zip"),
        note: "Zipped " + file.name + " " + formatBytes(file.size) + " → " + formatBytes(zipBytes.length)
      };
    }
    if (zipBytes.length >= file.size) {
      return { action: "cannot", reason: "Zipping did not make it smaller, and it is still over the cap." };
    }
    return {
      action: "cannot",
      reason: "Zipped but still " + formatBytes(zipBytes.length) + ", over the cap. Nothing was kept."
    };
  }

  async function fitFile(file, cap, preferWebP) {
    if (!file) return { action: "cannot", reason: "No file." };
    if (file.size <= cap) {
      return { action: "left", file: file, note: file.name + " already fits (" + formatBytes(file.size) + ")." };
    }
    var kind = kindOf(file.name);
    if (kind === "image") return shrinkImage(file, cap, preferWebP);
    if (kind === "packed") {
      return {
        action: "cannot",
        reason: file.name + " is already packed and still over the cap. FitSend will not fake a zip."
      };
    }
    return zipFile(file, cap);
  }

  root.FitSendEngine = {
    kindOf: kindOf,
    formatBytes: formatBytes,
    capForHost: capForHost,
    scaleKeepAspect: scaleKeepAspect,
    zipOne: zipOne,
    fitFile: fitFile
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
