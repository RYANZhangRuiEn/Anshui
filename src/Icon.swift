import AppKit
for size in [16,32,128,256,512] {
    for scale in 1...2 {
        let n=size*scale
        let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        let context=NSGraphicsContext(bitmapImageRep:rep)!
        NSGraphicsContext.current=context
        let cg=context.cgContext
        cg.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
        let box=NSBezierPath(roundedRect:NSRect(x:96,y:96,width:832,height:832),xRadius:193,yRadius:193)
        cg.saveGState()
        cg.setShadow(offset:CGSize(width:0,height:-12),blur:22,color:NSColor.black.withAlphaComponent(0.25).cgColor)
        NSColor.white.setFill();box.fill();cg.restoreGState()
        NSGradient(starting:NSColor(srgbRed:0.61,green:0.56,blue:1,alpha:1),ending:NSColor(srgbRed:0.19,green:0.15,blue:0.57,alpha:1))!.draw(in:box,angle:-58)
        let moon=NSBezierPath()
        moon.move(to:NSPoint(x:488,y:790))
        moon.curve(to:NSPoint(x:786,y:464),controlPoint1:NSPoint(x:414,y:587),controlPoint2:NSPoint(x:596,y:400))
        moon.curve(to:NSPoint(x:246,y:440),controlPoint1:NSPoint(x:726,y:149),controlPoint2:NSPoint(x:307,y:159))
        moon.curve(to:NSPoint(x:488,y:790),controlPoint1:NSPoint(x:201,y:620),controlPoint2:NSPoint(x:333,y:776))
        NSGradient(starting:.white,ending:NSColor(srgbRed:0.83,green:0.84,blue:1,alpha:1))!.draw(in:moon,angle:-86)
        func star(_ x:CGFloat,_ y:CGFloat,_ r:CGFloat){
            cg.beginPath();cg.move(to:CGPoint(x:x,y:y+r))
            for (a,b) in [(1,0),(0,-1),(-1,0),(0,1)]{
                cg.addQuadCurve(to:CGPoint(x:x+r*CGFloat(a),y:y+r*CGFloat(b)),control:CGPoint(x:x,y:y))
            }
            cg.setFillColor(NSColor(srgbRed:1,green:0.9,blue:0.72,alpha:1).cgColor);cg.fillPath()
        }
        star(650,672,129);star(782,766,47)
        context.flushGraphics();NSGraphicsContext.restoreGraphicsState()
        let path=CommandLine.arguments[1]+"/icon_\(size)x\(size)"+(scale==1 ? "":"@2x")+".png"
        try rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:path))
    }
}
