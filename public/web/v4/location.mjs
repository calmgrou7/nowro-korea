export function mapLinks(title,lat,lng){
 const q=encodeURIComponent(title||'');
 // This service lists Korean places. Missing/zero/out-of-region coordinates
 // should open a name search rather than a pin at an unrelated location.
 const located=Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=33&&lat<=39&&lng>=124&&lng<=132;
 return {naver:'https://map.naver.com/p/search/'+q,kakao:located?'https://map.kakao.com/link/map/'+q+','+lat+','+lng:'https://map.kakao.com/?q='+q,kakaoTo:located?'https://map.kakao.com/link/to/'+q+','+lat+','+lng:''};
}
