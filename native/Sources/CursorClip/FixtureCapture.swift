import AppKit

/// View-only evidence for an explicitly isolated synthetic fixture. This never starts in normal mode.
@MainActor func startFixtureCapture(root:URL,view:@escaping @MainActor ()->NSView?)->Timer {
    func capture(_ name:String) {
        guard let target=view() else{return}
        target.layoutSubtreeIfNeeded();target.displayIfNeeded()
        guard let rep=target.bitmapImageRepForCachingDisplay(in:target.bounds) else{return}
        target.cacheDisplay(in:target.bounds,to:rep)
        if let data=rep.representation(using:.png,properties:[:]) { try? data.write(to:root.appendingPathComponent(name),options:.atomic) }
    }
    DispatchQueue.main.asyncAfter(deadline:.now()+0.3) { capture("popup.png") }
    return Timer.scheduledTimer(withTimeInterval:0.2,repeats:true) { _ in
        MainActor.assumeIsolated {
            let request=root.appendingPathComponent("capture.request")
            guard let values=try? request.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey]),values.isRegularFile==true,values.isSymbolicLink != true else{return}
            try? FileManager.default.removeItem(at:request)
            capture("current-view.png")
        }
    }
}
