//go:build ignore

// Builds payload.zip: server, shared, built UI, production node_modules, and Node and ffmpeg for Windows.
package main

import (
	"archive/zip"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

func main() {
	out, err := os.Create("payload.zip")
	if err != nil {
		panic(err)
	}
	z := zip.NewWriter(out)
	add := func(src, dst string) {
		e := filepath.WalkDir(src, func(p string, d fs.DirEntry, e error) error {
			if e != nil || d.IsDir() || strings.HasSuffix(p, ".map") {
				return e
			}
			rel, _ := filepath.Rel(src, p)
			w, _ := z.Create(filepath.ToSlash(filepath.Join(dst, rel)))
			f, e := os.Open(p)
			if e != nil {
				return e
			}
			defer f.Close()
			_, e = io.Copy(w, f)
			return e
		})
		if e != nil {
			panic(e)
		}
	}
	add("../server", "server")
	add("../shared", "shared")
	add("../web/dist", "web/dist")
	add("stage/node_modules", "node_modules")
	add("runtime", "runtime")
	add("../notices", "notices")
	add("../package.json", "package.json")
	if err := z.Close(); err != nil {
		panic(err)
	}
	out.Close()
}
