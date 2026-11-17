from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status

def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if response is not None:
        customized_response = {
            'success': False,
            'status_code': response.status_code,
            'errors': response.data,
            'message': getattr(exc, 'detail', 'An error occurred while processing the request.')
        }
        if isinstance(customized_response['message'], (dict, list)):
            customized_response['message'] = 'Validation failed.'
        response.data = customized_response
    else:
        # Handle unhandled server errors gracefully
        customized_response = {
            'success': False,
            'status_code': status.HTTP_500_INTERNAL_SERVER_ERROR,
            'errors': str(exc),
            'message': 'Internal server error occurred.'
        }
        response = Response(customized_response, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return response
