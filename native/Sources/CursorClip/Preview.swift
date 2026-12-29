import AppKit
import CoreText
import SwiftUI

enum PreviewLayout {
    static let font=NSFont.systemFont(ofSize:12)
    static func preview(_ text:String)->String { String(decoding:Array(text.utf16.prefix(300)),as:UTF16.self) }
    static func attributed(_ text:String)->NSAttributedString { NSAttributedString(string:text,attributes:[.font:font,.foregroundColor:NSColor(Palette.text)]) }
    static func lines(_ text:String,width:CGFloat)->[String] {
        let value=preview(text) as NSString
        guard value.length>0,width>0 else{return []}
        let typesetter=CTTypesetterCreateWithAttributedString(attributed(value as String))
        let ellipsis="…",ellipsisWidth=CGFloat(CTLineGetTypographicBounds(CTLineCreateWithAttributedString(attributed(ellipsis)),nil,nil,nil))
        var result:[String]=[],offset=0
        while offset<value.length && result.count<2 {
            var count=max(1,CTTypesetterSuggestLineBreak(typesetter,offset,Double(width)))
            count=min(count,value.length-offset)
            let truncated=result.count==1 && offset+count<value.length
            if truncated {
                if width<=ellipsisWidth { result.append(ellipsis);break }
                count=max(1,CTTypesetterSuggestLineBreak(typesetter,offset,Double(width-ellipsisWidth)))
                count=min(count,value.length-offset)
            }
            var line=value.substring(with:NSRange(location:offset,length:count))
            while line.last=="\n" || line.last=="\r" || line.last=="\r\n" { line.removeLast() }
            result.append(line+(truncated ? ellipsis:""))
            offset += count
        }
        return result
    }
}

final class PreviewTextView:NSView {
    var text="" { didSet { needsDisplay=true } }
    override var isFlipped:Bool { true }
    override var intrinsicContentSize:NSSize { NSSize(width:NSView.noIntrinsicMetric,height:18) }
    override func draw(_ dirtyRect:NSRect) {
        guard let context=NSGraphicsContext.current?.cgContext else{return}
        context.saveGState();defer{context.restoreGState()}
        context.clip(to:bounds);context.setShouldAntialias(true);context.setShouldSmoothFonts(false)
        context.textMatrix=CGAffineTransform(scaleX:1,y:-1)
        let font=PreviewLayout.font,baseline=(18-(font.ascender-font.descender))/2+font.ascender
        for (index,line) in PreviewLayout.lines(text,width:bounds.width).enumerated() {
            context.textPosition=CGPoint(x:0,y:baseline+CGFloat(index)*18)
            CTLineDraw(CTLineCreateWithAttributedString(PreviewLayout.attributed(line)),context)
        }
    }
}
struct ReferencePreview:NSViewRepresentable {
    let text:String
    func makeNSView(context:Context)->PreviewTextView { let view=PreviewTextView();view.setAccessibilityElement(false);return view }
    func updateNSView(_ view:PreviewTextView,context:Context) { view.text=text }
    func sizeThatFits(_ proposal:ProposedViewSize,nsView:PreviewTextView,context:Context)->CGSize? {
        let width=proposal.width ?? 267
        return CGSize(width:width,height:CGFloat(PreviewLayout.lines(text,width:width).count)*18)
    }
}
struct RowBottomBorder:Shape {
    func path(in rect:CGRect)->Path {
        let w=rect.width,h=rect.height,r:CGFloat=5,k:CGFloat=0.5522847498
        var p=Path();p.move(to:CGPoint(x:0,y:h-r))
        p.addCurve(to:CGPoint(x:r,y:h),control1:CGPoint(x:0,y:h-r+r*k),control2:CGPoint(x:r-r*k,y:h))
        p.addLine(to:CGPoint(x:w-r,y:h))
        p.addCurve(to:CGPoint(x:w,y:h-r),control1:CGPoint(x:w-r+r*k,y:h),control2:CGPoint(x:w,y:h-r+r*k))
        p.addCurve(to:CGPoint(x:w-r,y:h-1),control1:CGPoint(x:w,y:h-r+(r-1)*k),control2:CGPoint(x:w-r+r*k,y:h-1))
        p.addLine(to:CGPoint(x:r,y:h-1))
        p.addCurve(to:CGPoint(x:0,y:h-r),control1:CGPoint(x:r-r*k,y:h-1),control2:CGPoint(x:0,y:h-r+(r-1)*k))
        p.closeSubpath();return p
    }
}
