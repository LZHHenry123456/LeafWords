typedef signed char BOOL;
typedef unsigned long NSUInteger;
typedef struct { double x, y; } CGPoint;
typedef struct { double width, height; } CGSize;
typedef struct { CGPoint origin; CGSize size; } CGRect;
@class NSString, NSURL, NSDictionary, UIApplication;
__attribute__((objc_root_class)) @interface NSObject
+ (instancetype)alloc;
- (instancetype)init;
@end
@interface NSBundle : NSObject
+ (instancetype)mainBundle;
- (NSURL *)URLForResource:(NSString *)name withExtension:(NSString *)extension;
@end
@interface UIView : NSObject
@property CGRect frame;
@property(readonly) CGRect bounds;
@property NSUInteger autoresizingMask;
- (void)addSubview:(UIView *)child;
@end
@interface UIViewController : NSObject
@property(strong) UIView *view;
@end
@interface UIWindow : UIView
- (instancetype)initWithFrame:(CGRect)rect;
@property(strong) UIViewController *rootViewController;
- (void)makeKeyAndVisible;
@end
@interface UIScreen : NSObject
+ (instancetype)mainScreen;
@property(readonly) CGRect bounds;
@end
@interface UIResponder : NSObject @end
@interface WKPreferences : NSObject
@property BOOL javaScriptCanOpenWindowsAutomatically;
@end
@interface WKWebViewConfiguration : NSObject
@property(readonly) WKPreferences *preferences;
@property NSUInteger mediaTypesRequiringUserActionForPlayback;
@property BOOL allowsInlineMediaPlayback;
@end
@interface NSString : NSObject
- (BOOL)isEqualToString:(NSString *)other;
@end
@interface NSURL : NSObject
@property(readonly) NSURL *URLByDeletingLastPathComponent;
@property(readonly) NSString *host;
@property(readonly) NSString *scheme;
@end
@interface NSURLRequest : NSObject
@property(readonly) NSURL *URL;
@end
@interface WKNavigationAction : NSObject
@property(readonly) NSURLRequest *request;
@end
@interface UIApplication : NSObject
+ (instancetype)sharedApplication;
- (void)openURL:(NSURL *)url options:(NSDictionary *)options completionHandler:(id)completion;
@end
@interface WKWebView : UIView
@property(nonatomic,weak) id UIDelegate;
- (instancetype)initWithFrame:(CGRect)rect configuration:(WKWebViewConfiguration *)config;
- (id)loadFileURL:(NSURL *)file allowingReadAccessToURL:(NSURL *)access;
@end
extern int UIApplicationMain(int argc, char **argv, NSString *principal, NSString *delegate);
@interface LeafDelegate : UIResponder
@property(strong,nonatomic) UIWindow *window;
@end
@implementation LeafDelegate
- (WKWebView *)webView:(WKWebView *)view createWebViewWithConfiguration:(WKWebViewConfiguration *)config forNavigationAction:(WKNavigationAction *)action windowFeatures:(id)features {
    NSURL *url = action.request.URL;
    if ([url.scheme isEqualToString:@"https"] && ([url.host isEqualToString:@"github.com"] || [url.host isEqualToString:@"gitee.com"]))
        [[UIApplication sharedApplication] openURL:url options:(NSDictionary *)0 completionHandler:(id)0];
    return (WKWebView *)0;
}
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
    self.window = [[UIWindow alloc] initWithFrame:[UIScreen mainScreen].bounds];
    UIViewController *controller = [[UIViewController alloc] init];
    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    config.mediaTypesRequiringUserActionForPlayback = 0;
    config.allowsInlineMediaPlayback = 1;
    config.preferences.javaScriptCanOpenWindowsAutomatically = 1;
    WKWebView *browser = [[WKWebView alloc] initWithFrame:controller.view.bounds configuration:config];
    browser.UIDelegate = self;
    browser.autoresizingMask = (1 << 1) | (1 << 4);
    [controller.view addSubview:browser];
    self.window.rootViewController = controller;
    [self.window makeKeyAndVisible];
    NSURL *page = [[NSBundle mainBundle] URLForResource:@"index" withExtension:@"html"];
    [browser loadFileURL:page allowingReadAccessToURL:page.URLByDeletingLastPathComponent];
    return 1;
}
@end
int main(int argc, char **argv) {
    @autoreleasepool { return UIApplicationMain(argc, argv, (NSString *)0, @"LeafDelegate"); }
}
