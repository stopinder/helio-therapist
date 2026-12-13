// Display sizes in CSS pixels. PDF points use the same physical size at 72/96.
export const logoSizes={small:[80,40],medium:[112,56],large:[152,76]}
export function logoDimensions(logo,size){
  const [maxWidth,maxHeight]=Object.hasOwn(logoSizes,size)?logoSizes[size]:logoSizes.medium
  const factor=Math.min(maxWidth/logo.width,maxHeight/logo.height)
  return {width:Math.max(1,Math.round(logo.width*factor)),height:Math.max(1,Math.round(logo.height*factor))}
}
