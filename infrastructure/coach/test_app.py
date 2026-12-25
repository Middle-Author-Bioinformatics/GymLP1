import os
import unittest
from unittest.mock import patch
os.environ.update(TABLE_NAME="test", VIDEO_BUCKET="test", AWS_DEFAULT_REGION="us-east-1",
                  AWS_ACCESS_KEY_ID="fake", AWS_SECRET_ACCESS_KEY="fake", AWS_EC2_METADATA_DISABLED="true")
import app


class PreflightTests(unittest.TestCase):
    paths = ("/me", "/courses", "/enrollments", "/workouts", "/pairs/example/messages")

    @staticmethod
    def event(method, path):
        return {
            "version": "2.0",
            "rawPath": "/prod" + path,
            "requestContext": {"http": {"method": method, "path": "/prod" + path}},
            "headers": {
                "origin": "https://example.amplifyapp.com",
                "access-control-request-method": "GET",
                "access-control-request-headers": "authorization,content-type",
            },
        }

    def test_preflight_returns_empty_success_before_auth_or_dispatch(self):
        with patch.object(app, "identity") as identity, patch.object(app, "dispatch") as dispatch:
            for path in self.paths:
                for requested in ("GET", "POST"):
                    with self.subTest(path=path, requested=requested):
                        event = self.event("OPTIONS", path)
                        event["headers"]["access-control-request-method"] = requested
                        result = app.handler(event, None)
                        self.assertEqual(result["statusCode"], 204)
                        self.assertEqual(result["body"], "")
            identity.assert_not_called()
            dispatch.assert_not_called()

    def test_actual_requests_still_require_auth_even_with_preflight_headers(self):
        with patch.object(app, "dispatch") as dispatch:
            for path in self.paths:
                for method in ("GET", "POST"):
                    with self.subTest(path=path, method=method):
                        result = app.handler(self.event(method, path), None)
                        self.assertEqual(result["statusCode"], 401)
            dispatch.assert_not_called()

    def test_authenticated_request_reaches_workspace(self):
        event = self.event("GET", "/me")
        event["requestContext"]["authorizer"] = {
            "jwt": {"claims": {"sub": "student", "token_use": "access"}}
        }
        with patch.object(app, "dispatch", return_value={}) as dispatch:
            self.assertEqual(app.handler(event, None)["statusCode"], 200)
            dispatch.assert_called_once_with("student", "client", "GET", "/me", {})


class SecurityTests(unittest.TestCase):
    def test_identity_from_verified_claims_only(self):
        with self.assertRaises(app.Problem):
            app.identity({"body":'{"role":"coach","sub":"attacker"}'})
        def event(groups, kind="access"):
            return {"requestContext":{"authorizer":{"jwt":{"claims":{"sub":"abc","token_use":kind,"cognito:groups":groups}}}}}
        self.assertEqual(app.identity(event("[trainers]")),("abc","coach"))
        self.assertEqual(app.identity(event("trainers-other")),("abc","client"))
        with self.assertRaises(app.Problem):
            app.identity(event("trainers","id"))
    def test_unconnected_pair_denied_across_endpoints(self):
        with patch.object(app,"get",return_value={"coach":"a","client":"b"}):
            for endpoint in ("messages","plans","workouts","videos","upload","confirm","play","review","plan-status"):
                with self.subTest(endpoint=endpoint), self.assertRaises(app.Problem) as caught:
                    app.dispatch("intruder","coach","GET","/pairs/p/"+endpoint,{})
                self.assertEqual(caught.exception.status,403)
    def test_client_cannot_publish_or_create_invite(self):
        for path in ("/courses","/invites"):
            with self.assertRaises(app.Problem) as caught:
                app.dispatch("client","client","POST",path,{})
            self.assertEqual(caught.exception.status,403)
    def test_message_author_cannot_be_spoofed(self):
        with patch.object(app,"get",return_value={"coach":"a","client":"b"}), patch.object(app,"put") as put:
            message=app.dispatch("b","client","POST","/pairs/p/messages",{"text":"hello","author":"a"})
            self.assertEqual(message["author"],"b")
            self.assertEqual(put.call_args.kwargs["author"],"b")
    def test_client_cannot_review(self):
        with patch.object(app,"get",side_effect=[{"coach":"a","client":"b"},{"author":"b","status":"pending"}]):
            with self.assertRaises(app.Problem):
                app.dispatch("b","client","POST","/pairs/p/review",{"id":"clip","review":"spoof"})
    def test_youtube_validation(self):
        self.assertEqual(app.lesson_video("https://www.youtube.com/watch?v=PG0yJ4BfHM8"),"PG0yJ4BfHM8")
        with self.assertRaises(app.Problem):
            app.lesson_video("javascript:alert(1)")
    def test_starter_course_references(self):
        self.assertEqual(app.STARTER["weeks"],4)
        self.assertEqual({l["video"] for l in app.STARTER["lessons"]},{"PG0yJ4BfHM8","qH3eAVD1ePs"})

if __name__=="__main__": unittest.main()
